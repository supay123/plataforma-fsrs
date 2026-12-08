import { cleanup, render, screen, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "../../lib/api/errors";
import type { FinalRankingRow } from "./api";
import { HostFinishedView } from "./HostFinishedView";
import { revealSchedule } from "./podium-model";

const mocks = vi.hoisted(() => ({ revealFinal: vi.fn() }));
vi.mock("./api", async (original) => ({ ...(await original<typeof import("./api")>()), revealFinal: mocks.revealFinal }));

const ranking: FinalRankingRow[] = [
  { position: 1, is_guest: false, display_name: "Ana P. B.", points: 2000, correct_count: 2 },
  { position: 2, is_guest: false, display_name: "Carla P. B.", points: 1000, correct_count: 1 },
  { position: 3, is_guest: false, display_name: "Beto P. B.", points: 0, correct_count: 0 },
];
const doneAt = revealSchedule(3).doneAt;
const advance = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

function show(props: { alreadyRevealed?: boolean; closing?: boolean } = {}) {
  const onClose = vi.fn(); const onRevealed = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><HostFinishedView roomId="room-1" ranking={ranking} alreadyRevealed={props.alreadyRevealed ?? false} closing={props.closing ?? false} onClose={onClose} onRevealed={onRevealed} shell={{ connected: 0, connection: "connected", exitLabel: "Cerrar la sala", onExit: vi.fn() }} /></QueryClientProvider>);
  return { onClose, onRevealed };
}

describe("HostFinishedView", () => {
  beforeEach(() => { vi.useFakeTimers(); mocks.revealFinal.mockReset(); mocks.revealFinal.mockResolvedValue({ status: "revealed" }); });
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  it("mientras corre la animación no avisa a los estudiantes ni deja cerrar la sala", async () => {
    show();
    await advance(doneAt - 1);
    expect(mocks.revealFinal).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Cerrar sala" })).not.toBeInTheDocument();
  });

  it("al terminar la animación avisa a los estudiantes una sola vez y aparece el botón de cerrar", async () => {
    const { onRevealed } = show();
    await advance(doneAt);
    expect(mocks.revealFinal).toHaveBeenCalledTimes(1);
    expect(mocks.revealFinal).toHaveBeenCalledWith("room-1");
    expect(onRevealed).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Cerrar sala" })).toBeEnabled();
    await advance(60_000);
    expect(mocks.revealFinal).toHaveBeenCalledTimes(1);
  });

  it("si el aviso falla, lo dice, ofrece reintentar y no deja cerrar hasta lograrlo", async () => {
    mocks.revealFinal.mockRejectedValueOnce(new AppError("room_not_found", "La sala ya no está disponible."));
    const { onRevealed } = show();
    await advance(doneAt);
    expect(screen.getByText(/No pudimos mostrar los resultados a los estudiantes/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cerrar sala" })).toBeDisabled();
    await act(async () => { screen.getByRole("button", { name: "Reintentar" }).click(); await vi.advanceTimersByTimeAsync(0); });
    expect(mocks.revealFinal).toHaveBeenCalledTimes(2);
    expect(onRevealed).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Cerrar sala" })).toBeEnabled();
    expect(screen.queryByText(/No pudimos mostrar/)).not.toBeInTheDocument();
  });

  it("si ya se avisó (recarga), muestra el podio completo sin animar ni volver a avisar", async () => {
    show({ alreadyRevealed: true });
    expect(screen.getByText("Ana P. B.")).toBeInTheDocument();
    expect(screen.getByText("Beto P. B.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cerrar sala" })).toBeEnabled();
    await advance(60_000);
    expect(mocks.revealFinal).not.toHaveBeenCalled();
  });

  it("cierra la sala con el botón", async () => {
    const { onClose } = show({ alreadyRevealed: true });
    await act(async () => { screen.getByRole("button", { name: "Cerrar sala" }).click(); });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
