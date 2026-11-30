import { afterEach, describe, expect, it, vi } from "vitest";
import { copyText } from "./clipboard";

describe("copyText", () => {
  afterEach(() => { vi.restoreAllMocks(); Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true }); });

  it("uses the clipboard API when it works", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    expect(await copyText("hola")).toBe(true);
    expect(writeText).toHaveBeenCalledWith("hola");
  });

  it("falls back to selecting a field when the API rejects", async () => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) }, configurable: true });
    document.execCommand = vi.fn().mockReturnValue(true);
    expect(await copyText("hola")).toBe(true);
    expect(document.execCommand).toHaveBeenCalledWith("copy");
    expect(document.querySelector("textarea")).toBeNull();
  });

  it("reports failure when nothing can copy", async () => {
    document.execCommand = vi.fn().mockReturnValue(false);
    expect(await copyText("hola")).toBe(false);
  });
});
