import type { FinalRankingRow } from "./api";

export type PodiumPosition = 1 | 2 | 3;
export interface PodiumPlace { position: PodiumPosition; row: FinalRankingRow }

// Milisegundos de la animación: primero entra el 3.º, luego el 2.º y, tras una pausa, el 1.º.
export const FIRST_REVEAL_MS = 800;
export const BETWEEN_REVEALS_MS = [2200, 3200] as const;
export const REST_AFTER_MS = 1800;
export const DONE_AFTER_MS = 900;

/** Los tres primeros que existan (con menos de tres estudiantes, los que haya). */
export function podiumPlaces(ranking: FinalRankingRow[]): PodiumPlace[] {
  return ranking.slice(0, 3).map((row, index) => ({ position: (index + 1) as PodiumPosition, row }));
}

/** Orden en que se revelan: de abajo hacia arriba (3.º, 2.º, 1.º), solo los que existen. */
export const revealOrder = (places: PodiumPlace[]): PodiumPlace[] => [...places].reverse();

/** Del 4.º en adelante, ya en orden descendente. */
export const restOfRanking = (ranking: FinalRankingRow[]): FinalRankingRow[] => ranking.slice(3);

/** Cuándo (ms desde que empieza) se revela cada lugar, cuándo aparece el resto y cuándo termina todo. */
export function revealSchedule(placeCount: number): { placeAt: number[]; restAt: number; doneAt: number } {
  const placeAt: number[] = [];
  let at = FIRST_REVEAL_MS;
  for (let index = 0; index < placeCount; index++) {
    placeAt.push(at);
    at += BETWEEN_REVEALS_MS[Math.min(index, BETWEEN_REVEALS_MS.length - 1)]!;
  }
  const lastReveal = placeAt.at(-1) ?? 0;
  const restAt = lastReveal + REST_AFTER_MS;
  return { placeAt, restAt, doneAt: restAt + DONE_AFTER_MS };
}
