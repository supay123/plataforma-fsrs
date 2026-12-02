import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useRotatingTip } from "./use-rotating-tip";

const TIPS = ["uno", "dos", "tres", "cuatro"];

describe("useRotatingTip", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("cambia cada intervalo y no repite hasta mostrarlos todos", () => {
    const { result } = renderHook(() => useRotatingTip(TIPS, 1000));
    const seen = [result.current];
    for (let index = 0; index < TIPS.length - 1; index++) {
      act(() => { vi.advanceTimersByTime(1000); });
      seen.push(result.current);
    }
    expect([...seen].sort()).toEqual([...TIPS].sort());
  });

  it("al agotarlos empieza otra vuelta sin repetir el último justo después", () => {
    const { result } = renderHook(() => useRotatingTip(TIPS, 1000));
    for (let index = 0; index < TIPS.length - 1; index++) act(() => { vi.advanceTimersByTime(1000); });
    const last = result.current;
    act(() => { vi.advanceTimersByTime(1000); });
    expect(TIPS).toContain(result.current);
    expect(result.current).not.toBe(last);
  });

  it("deja de rotar al desmontarse", () => {
    const { unmount } = renderHook(() => useRotatingTip(TIPS, 1000));
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
