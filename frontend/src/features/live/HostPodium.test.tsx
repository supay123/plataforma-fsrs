import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FinalRankingRow } from "./api";
import { HostPodium } from "./HostPodium";
import { revealSchedule } from "./podium-model";

const ranking = (count: number): FinalRankingRow[] => Array.from({ length: count }, (_, index) => ({ position: index + 1, is_guest: false, display_name: `Alumno ${index + 1}`, points: 1000 - index * 10, correct_count: 1 }));
const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
const shown = (name: string) => screen.queryByText(name) !== null;

describe("HostPodium animado", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  it("empieza sin mostrar a nadie", () => {
    render(<HostPodium ranking={ranking(5)} animate />);
    expect([1, 2, 3, 4, 5].some((place) => shown(`Alumno ${place}`))).toBe(false);
  });

  it("revela primero al tercero, luego al segundo y al final al primero, cada uno con sus puntos", () => {
    const { placeAt } = revealSchedule(3);
    render(<HostPodium ranking={ranking(5)} animate />);
    advance(placeAt[0]!);
    expect(shown("Alumno 3")).toBe(true);
    expect(shown("Alumno 2")).toBe(false);
    expect(screen.getByText("980")).toBeInTheDocument();
    advance(placeAt[1]! - placeAt[0]!);
    expect(shown("Alumno 2")).toBe(true);
    expect(shown("Alumno 1")).toBe(false);
    advance(placeAt[2]! - placeAt[1]!);
    expect(shown("Alumno 1")).toBe(true);
    expect(screen.getByText("1000")).toBeInTheDocument();
  });

  it("el resto aparece después del podio, en orden descendente", () => {
    const { placeAt, restAt } = revealSchedule(3);
    render(<HostPodium ranking={ranking(6)} animate />);
    advance(placeAt[2]!);
    expect(screen.queryByRole("list", { name: "Resto del ranking" })).not.toBeInTheDocument();
    advance(restAt - placeAt[2]!);
    const rest = screen.getByRole("list", { name: "Resto del ranking" });
    const rows = Array.from(rest.querySelectorAll("li")).map((item) => Array.from(item.querySelectorAll("span")).slice(0, 3).map((cell) => cell.textContent));
    expect(rows).toEqual([["4", "Alumno 4", "970"], ["5", "Alumno 5", "960"], ["6", "Alumno 6", "950"]]);
  });

  it("avisa una sola vez al terminar", () => {
    const onDone = vi.fn();
    const { doneAt } = revealSchedule(3);
    render(<HostPodium ranking={ranking(4)} animate onDone={onDone} />);
    advance(doneAt - 1);
    expect(onDone).not.toHaveBeenCalled();
    advance(1);
    expect(onDone).toHaveBeenCalledTimes(1);
    advance(60_000);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("anuncia cada lugar a los lectores de pantalla", () => {
    const { placeAt } = revealSchedule(3);
    render(<HostPodium ranking={ranking(3)} animate />);
    advance(placeAt[0]!);
    expect(screen.getByText("Tercer lugar: Alumno 3, 980 puntos.")).toBeInTheDocument();
  });

  it("con dos estudiantes revela primero al segundo", () => {
    const { placeAt } = revealSchedule(2);
    render(<HostPodium ranking={ranking(2)} animate />);
    advance(placeAt[0]!);
    expect(shown("Alumno 2")).toBe(true);
    expect(shown("Alumno 1")).toBe(false);
    advance(placeAt[1]! - placeAt[0]!);
    expect(shown("Alumno 1")).toBe(true);
  });

  it("con un solo estudiante muestra solo el primer lugar", () => {
    const { placeAt } = revealSchedule(1);
    render(<HostPodium ranking={ranking(1)} animate />);
    advance(placeAt[0]!);
    expect(shown("Alumno 1")).toBe(true);
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
  });

  it("al desmontarse cancela la animación y no avisa", () => {
    const onDone = vi.fn();
    const { unmount } = render(<HostPodium ranking={ranking(3)} animate onDone={onDone} />);
    unmount();
    advance(60_000);
    expect(onDone).not.toHaveBeenCalled();
  });
});

describe("HostPodium sin animación", () => {
  afterEach(cleanup);
  it("muestra todo de una vez y no avisa de que terminó", () => {
    const onDone = vi.fn();
    render(<HostPodium ranking={ranking(5)} animate={false} onDone={onDone} />);
    expect([1, 2, 3, 4, 5].every((place) => shown(`Alumno ${place}`))).toBe(true);
    expect(onDone).not.toHaveBeenCalled();
  });
});
