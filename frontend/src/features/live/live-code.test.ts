import { describe, expect, it } from "vitest";
import { formatCodeInput, isCompleteCode } from "./live-code";

describe("formatCodeInput", () => {
  it("pone en mayúsculas", () => expect(formatCodeInput("as3")).toBe("AS3"));
  it("añade el guion solo cuando hay una cuarta letra", () => {
    expect(formatCodeInput("AS3")).toBe("AS3");
    expect(formatCodeInput("AS3K")).toBe("AS3-K");
    expect(formatCodeInput("AS3KJ34")).toBe("AS3-KJ34");
  });
  it("permite borrar pasando por el guion", () => {
    // Al borrar la K de "AS3-K" el campo queda en "AS3-": el guion sobra y se quita.
    expect(formatCodeInput("AS3-")).toBe("AS3");
  });
  it("acepta un código pegado con guion, espacios o minúsculas", () => {
    expect(formatCodeInput("as3-kj34")).toBe("AS3-KJ34");
    expect(formatCodeInput(" AS3 KJ34 ")).toBe("AS3-KJ34");
  });
  it("ignora símbolos y recorta lo que sobra", () => {
    expect(formatCodeInput("a!s@3#")).toBe("AS3");
    expect(formatCodeInput("AS3KJ34999")).toBe("AS3-KJ34");
  });
  it("vacío sigue vacío", () => expect(formatCodeInput("")).toBe(""));
});

describe("isCompleteCode", () => {
  it("solo con 3 + guion + 4", () => {
    expect(isCompleteCode("AS3-KJ34")).toBe(true);
    expect(isCompleteCode("AS3-KJ3")).toBe(false);
    expect(isCompleteCode("AS3KJ34")).toBe(false);
    expect(isCompleteCode("")).toBe(false);
  });
});
