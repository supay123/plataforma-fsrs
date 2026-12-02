import { describe, expect, it } from "vitest";
import { LIVE_TIPS } from "./live-tips";

describe("LIVE_TIPS", () => {
  it("no tiene consejos vacíos ni repetidos", () => {
    expect(LIVE_TIPS.every((tip) => tip.trim().length > 20)).toBe(true);
    expect(new Set(LIVE_TIPS).size).toBe(LIVE_TIPS.length);
  });

  it("insiste en responder lo antes posible para quedar primero", () => {
    expect(LIVE_TIPS.some((tip) => /lo antes posible/.test(tip) && /primer lugar/.test(tip))).toBe(true);
  });

  it("explica que una respuesta correcta vale más que una equivocada", () => {
    expect(LIVE_TIPS.some((tip) => /correcta vale más que una equivocada/.test(tip))).toBe(true);
  });

  it("explica que hay que responder rápido y bien", () => {
    expect(LIVE_TIPS.some((tip) => /Rápido y bien/.test(tip))).toBe(true);
  });
});
