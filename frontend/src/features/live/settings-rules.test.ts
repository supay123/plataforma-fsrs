import { describe, expect, it } from "vitest";
import { DEFAULT_LIVE_SETTINGS } from "./api";
import { freePlanSimultaneousRooms, liveSettingsErrors, toLiveSettingsDraft } from "./settings-rules";

const draft = (changes: Partial<Record<keyof ReturnType<typeof toLiveSettingsDraft>, string>> = {}) => ({ ...toLiveSettingsDraft(DEFAULT_LIVE_SETTINGS), ...changes });

describe("liveSettingsErrors", () => {
  it("acepta los valores por defecto", () => expect(liveSettingsErrors(draft())).toEqual({}));
  it("pide un número entero", () => expect(liveSettingsErrors(draft({ max_students: "" })).max_students).toBe("Escribe un número entero."));
  it("exige puntajes múltiplos de 10", () => expect(liveSettingsErrors(draft({ max_points: "995" })).max_points).toBe("Debe ser múltiplo de 10."));
  it("exige un máximo mayor que el mínimo", () => expect(liveSettingsErrors(draft({ max_points: "100" })).max_points).toBe("Debe ser mayor que el puntaje mínimo."));
  it("no deja el máximo de alumnos bajo el aviso de lag", () => expect(liveSettingsErrors(draft({ max_students: "20" })).max_students).toBe("No puede ser menor que el aviso de lag."));
});

describe("freePlanSimultaneousRooms", () => {
  it("con 60 alumnos por sala caben 3 salas llenas", () => expect(freePlanSimultaneousRooms(60)).toBe(3));
  it("con 90 alumnos por sala caben 2", () => expect(freePlanSimultaneousRooms(90)).toBe(2));
});
