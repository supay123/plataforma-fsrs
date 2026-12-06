import { TABLES } from "../_shared/database.constants.ts";
import { AppError } from "../_shared/errors.ts";
import type { LiveSettings } from "../_shared/interfaces/live-room.interfaces.ts";
import { DEFAULT_LIVE_SETTINGS } from "../_shared/live-room.ts";
import type { EdgeContext } from "../_shared/types.ts";

const SETTINGS_COLUMNS =
  "enabled,lag_warning_students,max_students,max_points,min_points,seconds_to_min_points";

/** Configuración guardada de la institución; sin fila devuelve la de por defecto (desactivado). */
export async function loadLiveSettings(
  context: EdgeContext,
  collegeId: string,
): Promise<LiveSettings> {
  const { data, error } = await context.supabaseAdmin
    .from(TABLES.collegeLiveSettings)
    .select(SETTINGS_COLUMNS)
    .eq("college_id", collegeId)
    .maybeSingle();
  if (error) throw new AppError(500, "live_settings_failed", error.message);
  return data ?? DEFAULT_LIVE_SETTINGS;
}
