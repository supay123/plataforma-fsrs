import { requireProfile } from "../_shared/auth.ts";
import { AppError, json } from "../_shared/errors.ts";
import type { EdgeContext } from "../_shared/types.ts";
import { optionalUuid } from "../_shared/validation.ts";
import { loadLiveSettings } from "./settings.ts";

/**
 * GET /live-room/settings
 * Configuración del modo en vivo de una institución. Anfitrión y estudiante
 * reciben la de su colegio; el admin indica la suya con ?college_id=.
 */
export async function getLiveSettings(
  request: Request,
  context: EdgeContext,
): Promise<Response> {
  const profile = await requireProfile(context, ["admin", "host", "student"]);
  const collegeId = profile.role === "admin"
    ? optionalUuid(
      new URL(request.url).searchParams.get("college_id"),
      "college_id",
    )
    : profile.college_id;
  if (!collegeId) {
    throw new AppError(
      400,
      "college_required",
      "college_id is required for administrators.",
    );
  }
  const settings = await loadLiveSettings(context, collegeId);
  return json({ college_id: collegeId, ...settings });
}
