import type { LiveSettings } from "./api";

export type LiveNumberField = Exclude<keyof LiveSettings, "enabled">;
export type LiveSettingsDraft = Record<LiveNumberField, string>;
export type LiveSettingsErrors = Partial<Record<LiveNumberField, string>>;

export const POINTS_STEP = 10;
// Conexiones de tiempo real que incluye el plan gratuito de Supabase, contadas en todo el proyecto.
export const SUPABASE_FREE_REALTIME_CONNECTIONS = 200;

export const toLiveSettingsDraft = (settings: LiveSettings): LiveSettingsDraft => ({
  lag_warning_students: String(settings.lag_warning_students),
  max_students: String(settings.max_students),
  max_points: String(settings.max_points),
  min_points: String(settings.min_points),
  seconds_to_min_points: String(settings.seconds_to_min_points),
});

const asNumber = (text: string) => (text.trim() === "" ? Number.NaN : Number(text));

/** Mismas reglas que valida la BD y el endpoint, para avisar antes de guardar. */
export function liveSettingsErrors(draft: LiveSettingsDraft): LiveSettingsErrors {
  const errors: LiveSettingsErrors = {};
  const value = {
    lag_warning_students: asNumber(draft.lag_warning_students),
    max_students: asNumber(draft.max_students),
    max_points: asNumber(draft.max_points),
    min_points: asNumber(draft.min_points),
    seconds_to_min_points: asNumber(draft.seconds_to_min_points),
  };
  for (const field of Object.keys(value) as LiveNumberField[]) {
    if (!Number.isInteger(value[field])) errors[field] = "Escribe un número entero.";
    else if (value[field] < 1) errors[field] = "Debe ser al menos 1.";
  }
  for (const field of ["max_points", "min_points"] as const) {
    if (!errors[field] && value[field] % POINTS_STEP !== 0) errors[field] = `Debe ser múltiplo de ${POINTS_STEP}.`;
  }
  if (!errors.min_points && value.min_points < POINTS_STEP) errors.min_points = `Debe ser al menos ${POINTS_STEP}.`;
  if (!errors.max_students && !errors.lag_warning_students && value.max_students < value.lag_warning_students) {
    errors.max_students = "No puede ser menor que el aviso de lag.";
  }
  if (!errors.max_points && !errors.min_points && value.max_points <= value.min_points) {
    errors.max_points = "Debe ser mayor que el puntaje mínimo.";
  }
  return errors;
}

export const parseLiveSettingsDraft = (draft: LiveSettingsDraft): Omit<LiveSettings, "enabled"> => ({
  lag_warning_students: Number(draft.lag_warning_students),
  max_students: Number(draft.max_students),
  max_points: Number(draft.max_points),
  min_points: Number(draft.min_points),
  seconds_to_min_points: Number(draft.seconds_to_min_points),
});

/** Salas llenas que caben a la vez en el plan gratuito (cada sala suma sus alumnos y su anfitrión). */
export function freePlanSimultaneousRooms(maxStudents: number): number {
  return Math.floor(SUPABASE_FREE_REALTIME_CONNECTIONS / (maxStudents + 1));
}
