import { describe, expect, it } from "vitest";
import type { FinalRankingRow } from "./api";
import { BETWEEN_REVEALS_MS, DONE_AFTER_MS, FIRST_REVEAL_MS, REST_AFTER_MS, podiumPlaces, restOfRanking, revealOrder, revealSchedule } from "./podium-model";

const ranking = (count: number): FinalRankingRow[] => Array.from({ length: count }, (_, index) => ({ position: index + 1, is_guest: false, display_name: `Alumno ${index + 1}`, points: 1000 - index * 10, correct_count: 1 }));

describe("podiumPlaces", () => {
  it("toma los tres primeros", () => expect(podiumPlaces(ranking(6)).map((place) => place.position)).toEqual([1, 2, 3]));
  it("con menos de tres estudiantes, los que haya", () => {
    expect(podiumPlaces(ranking(2)).map((place) => place.position)).toEqual([1, 2]);
    expect(podiumPlaces(ranking(1)).map((place) => place.position)).toEqual([1]);
  });
});

describe("revealOrder", () => {
  it("revela del 3.º al 1.º", () => expect(revealOrder(podiumPlaces(ranking(5))).map((place) => place.position)).toEqual([3, 2, 1]));
  it("con dos estudiantes revela primero el 2.º", () => expect(revealOrder(podiumPlaces(ranking(2))).map((place) => place.position)).toEqual([2, 1]));
  it("con uno solo revela el 1.º", () => expect(revealOrder(podiumPlaces(ranking(1))).map((place) => place.position)).toEqual([1]));
});

describe("restOfRanking", () => {
  it("empieza en el 4.º y conserva el orden descendente", () => expect(restOfRanking(ranking(6)).map((row) => row.position)).toEqual([4, 5, 6]));
  it("sin más de tres estudiantes está vacío", () => expect(restOfRanking(ranking(3))).toEqual([]));
});

describe("revealSchedule", () => {
  it("con tres lugares: 3.º, 2.º y 1.º con pausas crecientes, luego el resto y el fin", () => {
    const schedule = revealSchedule(3);
    expect(schedule.placeAt).toEqual([FIRST_REVEAL_MS, FIRST_REVEAL_MS + BETWEEN_REVEALS_MS[0], FIRST_REVEAL_MS + BETWEEN_REVEALS_MS[0] + BETWEEN_REVEALS_MS[1]]);
    expect(schedule.restAt).toBe(schedule.placeAt[2]! + REST_AFTER_MS);
    expect(schedule.doneAt).toBe(schedule.restAt + DONE_AFTER_MS);
  });
  it("la pausa antes del primer puesto es la más larga", () => expect(BETWEEN_REVEALS_MS[1]).toBeGreaterThan(BETWEEN_REVEALS_MS[0]));
  it("con un solo lugar no hay pausas intermedias", () => expect(revealSchedule(1).placeAt).toEqual([FIRST_REVEAL_MS]));
  it("sin lugares igual termina", () => expect(revealSchedule(0).doneAt).toBe(REST_AFTER_MS + DONE_AFTER_MS));
});
