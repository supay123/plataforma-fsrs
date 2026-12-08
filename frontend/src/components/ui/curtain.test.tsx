import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CurtainProvider } from "./curtain";
import { useCurtain } from "./curtain-context";

function Screen({ loading }: { loading: boolean }) {
  useCurtain(loading);
  return <p>Pantalla</p>;
}
const view = (loading: boolean) => <CurtainProvider><Screen loading={loading} /></CurtainProvider>;
const curtain = () => screen.queryByRole("status", { name: "Cargando" });
const bar = () => screen.queryByRole("progressbar", { name: "Progreso de carga" });
const wait = (milliseconds: number) => act(() => vi.advanceTimersByTimeAsync(milliseconds));

describe("telón de carga", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  it("una carga rápida se ve un momento y sube sin barra", async () => {
    const { rerender } = render(view(true));
    expect(curtain()).toBeInTheDocument();
    rerender(view(false));
    await wait(500);
    expect(curtain()).toBeInTheDocument();
    expect(bar()).not.toBeInTheDocument();
    await wait(500);
    expect(curtain()).not.toBeInTheDocument();
  });

  it("una carga larga muestra la barra y la completa antes de subir", async () => {
    const { rerender } = render(view(true));
    await wait(4000);
    expect(bar()).toBeInTheDocument();
    rerender(view(false));
    await wait(0);
    expect(bar()).toHaveAttribute("aria-valuenow", "100");
    await wait(300);
    expect(curtain()).not.toBeInTheDocument();
  });

  it("no existe hasta que algo carga", () => {
    render(view(false));
    expect(curtain()).not.toBeInTheDocument();
  });
});
