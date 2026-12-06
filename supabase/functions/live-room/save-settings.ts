import { requireProfile, writeAudit } from "../_shared/auth.ts";
import { TABLES } from "../_shared/database.constants.ts";
import { AppError, json, readJson } from "../_shared/errors.ts";
import { mergeLiveSettings } from "../_shared/live-room.ts";
import type { EdgeContext } from "../_shared/types.ts";
import { uuid } from "../_shared/validation.ts";
import type { SaveLiveSettingsBody } from "./interfaces.ts";
import { loadLiveSettings } from "./settings.ts";

/**
 * PUT /live-room/settings
 * Modifica la configuración del modo en vivo de una institución (solo admin).
 * Los campos que no se envían conservan su valor.
 */
export async function saveLiveSettings(
  request: Request,
  context: EdgeContext,
): Promise<Response> {
  const admin = await requireProfile(context, ["admin"]);
  const body = await readJson<SaveLiveSettingsBody>(request);
  const collegeId = uuid(body.college_id, "college_id");

  const { data: college, error: collegeError } = await context.supabaseAdmin
    .from(TABLES.colleges)
    .select("id")
    .eq("id", collegeId)
    .maybeSingle();
  if (collegeError || !college) {
    throw new AppError(404, "college_not_found", "College not found.");
  }

  const next = mergeLiveSettings(
    await loadLiveSettings(context, collegeId),
    body as Record<string, unknown>,
  );
  const { error } = await context.supabaseAdmin
    .from(TABLES.collegeLiveSettings)
    .upsert({ college_id: collegeId, ...next }, { onConflict: "college_id" });
  if (error) {
    throw new AppError(500, "live_settings_save_failed", error.message);
  }

  await writeAudit(
    context,
    admin,
    "live.settings_updated",
    "college",
    collegeId,
    {
      ...next,
    },
  );
  return json({ college_id: collegeId, ...next });
}
