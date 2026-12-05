import { requireProfile } from "../_shared/auth.ts";
import { TABLES } from "../_shared/database.constants.ts";
import { AppError, json } from "../_shared/errors.ts";
import type { EdgeContext } from "../_shared/types.ts";
import { uuid } from "../_shared/validation.ts";

/** DELETE /live-room/rankings?id= — borra un resultado final del anfitrión (sus estudiantes se borran en cascada). */
export async function deleteRanking(
  request: Request,
  context: EdgeContext,
): Promise<Response> {
  const host = await requireProfile(context, ["host"]);
  const rankingId = uuid(new URL(request.url).searchParams.get("id"), "id");
  const { data, error } = await context.supabaseAdmin
    .from(TABLES.liveRankings)
    .delete()
    .eq("id", rankingId)
    .eq("host_id", host.id)
    .select("id");
  if (error) throw new AppError(500, "live_rankings_failed", error.message);
  if (!data?.length) {
    throw new AppError(404, "ranking_not_found", "Ranking not found.");
  }
  return json({ status: "deleted" });
}
