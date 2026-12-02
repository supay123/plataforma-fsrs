import { AppError } from "./errors.ts";
import type { LiveSettings } from "./interfaces/live-room.interfaces.ts";
import { boolean } from "./validation.ts";

export const DEFAULT_LIVE_SETTINGS: LiveSettings = {
  enabled: false,
  lag_warning_students: 30,
  max_students: 60,
  max_points: 1000,
  min_points: 100,
  seconds_to_min_points: 120,
};

const POINTS_STEP = 10;

function integerAtLeast(
  value: unknown,
  field: string,
  minimum: number,
): number {
  if (!Number.isInteger(value) || (value as number) < minimum) {
    throw new AppError(
      400,
      "validation_error",
      `${field} must be an integer of at least ${minimum}.`,
      { field },
    );
  }
  return value as number;
}

function pointsMultipleOfStep(value: unknown, field: string): number {
  const points = integerAtLeast(value, field, POINTS_STEP);
  if (points % POINTS_STEP !== 0) {
    throw new AppError(
      400,
      "validation_error",
      `${field} must be a multiple of ${POINTS_STEP}.`,
      { field },
    );
  }
  return points;
}

/** Une lo enviado con la configuración guardada y valida las relaciones entre campos. */
export function mergeLiveSettings(
  saved: LiveSettings,
  body: Record<string, unknown>,
): LiveSettings {
  const next: LiveSettings = {
    enabled: body.enabled === undefined
      ? saved.enabled
      : boolean(body.enabled, "enabled"),
    lag_warning_students: body.lag_warning_students === undefined
      ? saved.lag_warning_students
      : integerAtLeast(body.lag_warning_students, "lag_warning_students", 1),
    max_students: body.max_students === undefined
      ? saved.max_students
      : integerAtLeast(body.max_students, "max_students", 1),
    max_points: body.max_points === undefined
      ? saved.max_points
      : pointsMultipleOfStep(body.max_points, "max_points"),
    min_points: body.min_points === undefined
      ? saved.min_points
      : pointsMultipleOfStep(body.min_points, "min_points"),
    seconds_to_min_points: body.seconds_to_min_points === undefined
      ? saved.seconds_to_min_points
      : integerAtLeast(body.seconds_to_min_points, "seconds_to_min_points", 1),
  };
  if (next.max_students < next.lag_warning_students) {
    throw new AppError(
      400,
      "validation_error",
      "max_students cannot be lower than lag_warning_students.",
      { field: "max_students" },
    );
  }
  if (next.max_points <= next.min_points) {
    throw new AppError(
      400,
      "validation_error",
      "max_points must be greater than min_points.",
      { field: "max_points" },
    );
  }
  return next;
}

/**
 * Puntos de una respuesta. Solo suman las correctas: bajan en línea recta del
 * máximo al mínimo durante `min(timer, segundos configurados)` y, pasado ese
 * tiempo, se quedan en el mínimo. Siempre múltiplos de 10.
 */
export function calculateLivePoints(input: {
  isCorrect: boolean;
  elapsedSeconds: number;
  timerSeconds: number | null;
  settings: Pick<
    LiveSettings,
    "max_points" | "min_points" | "seconds_to_min_points"
  >;
}): number {
  if (!input.isCorrect) return 0;
  const { max_points, min_points, seconds_to_min_points } = input.settings;
  const curveSeconds = input.timerSeconds === null
    ? seconds_to_min_points
    : Math.min(input.timerSeconds, seconds_to_min_points);
  const progress = Math.min(
    Math.max(input.elapsedSeconds / curveSeconds, 0),
    1,
  );
  const raw = max_points - (max_points - min_points) * progress;
  return Math.round(raw / POINTS_STEP) * POINTS_STEP;
}

export interface LivePlayerScore {
  player_id: string;
  points: number;
  correct_count: number;
  joined_at: string;
}

/** Orden del ranking: más puntos, luego más aciertos, luego quien entró antes. */
export function rankLivePlayers<T extends LivePlayerScore>(
  players: T[],
): Array<T & { position: number }> {
  return [...players]
    .sort((a, b) =>
      b.points - a.points ||
      b.correct_count - a.correct_count ||
      a.joined_at.localeCompare(b.joined_at) ||
      a.player_id.localeCompare(b.player_id)
    )
    .map((player, index) => ({ ...player, position: index + 1 }));
}

const LIVE_CODE_PATTERN = /^([A-Z0-9]{3})-?([A-Z0-9]{4})$/;

/** Código de sala con el guion opcional y en cualquier caja: "as3kj34" → "AS3-KJ34". */
export function normalizeLiveCode(value: unknown): string {
  const match = typeof value === "string"
    ? LIVE_CODE_PATTERN.exec(value.trim().toUpperCase())
    : null;
  if (!match) {
    throw new AppError(
      400,
      "invalid_room_code",
      "The room code must have 3 letters or digits, a dash and 4 more.",
      { field: "code" },
    );
  }
  return `${match[1]}-${match[2]}`;
}

/** Canal de la sala: anfitrión y estudiantes dentro. */
export const liveRoomTopic = (roomId: string) => `live-room:${roomId}`;
/** Canal solo del anfitrión (conteos de respuestas y quién entra o sale). */
export const liveHostTopic = (roomId: string) => `live-room-host:${roomId}`;

/** Entero opcional dentro de un rango; `undefined` y `null` son "sin valor". */
export function optionalIntegerInRange(
  value: unknown,
  field: string,
  minimum: number,
  maximum: number,
): number | null {
  if (value === undefined || value === null) return null;
  if (
    !Number.isInteger(value) || (value as number) < minimum ||
    (value as number) > maximum
  ) {
    throw new AppError(
      400,
      "validation_error",
      `${field} must be an integer between ${minimum} and ${maximum}.`,
      { field },
    );
  }
  return value as number;
}
