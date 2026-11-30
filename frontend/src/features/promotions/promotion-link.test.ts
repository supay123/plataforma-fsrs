import { describe, expect, it } from "vitest";
import { claimWhatsappUrl } from "./promotion-link";

describe("claimWhatsappUrl", () => {
  it("writes to the claims number with the price and the code", () => {
    const url = new URL(claimWhatsappUrl(12.9, "FTG-GSE"));
    expect(url.origin + url.pathname).toBe("https://wa.me/51942722127");
    expect(url.searchParams.get("text")).toBe("Acabo de completar la prueba y quiero reclamar el precio exclusivo de S/12.90. Mi código es: FTG-GSE");
  });

  it("leaves the code sentence out when there is none", () => {
    const text = new URL(claimWhatsappUrl(12.9, null)).searchParams.get("text");
    expect(text).toBe("Acabo de completar la prueba y quiero reclamar el precio exclusivo de S/12.90.");
  });
});
