import { requireProfile } from "../_shared/auth.ts";
import { TABLES } from "../_shared/database.constants.ts";
import { AppError, json } from "../_shared/errors.ts";
import type { EdgeContext } from "../_shared/types.ts";
import { uuid } from "../_shared/validation.ts";

/** GET /live-room/rankings/entries?id= — todos los estudiantes de un resultado final, por puesto. */
export async function getRankingEntries(
  request: Request,
  context: EdgeContext,
): Promise<Response> {
  const host = await requireProfile(context, ["host"]);
  const rankingId = uuid(
    new URL(request.url).searchParams.get("id"),
    "id",
  );
  const { data: ranking, error: rankingError } = await context.supabaseAdmin
    .from(TABLES.liveRankings)
    .select(
      "id,room_code,topic_name,question_count,timer_seconds,player_count,created_at",
    )
    .eq("id", rankingId)
    .eq("host_id", host.id)
    .maybeSingle();
  if (rankingError) {
    throw new AppError(500, "live_rankings_failed", rankingError.message);
  }
  if (!ranking) {
    throw new AppError(404, "ranking_not_found", "Ranking not found.");
  }
  const { data: entries, error } = await context.supabaseAdmin
    .from(TABLES.liveRankingEntries)
    .select("position,display_name,is_guest,points,correct_count")
    .eq("ranking_id", rankingId)
    .order("position");
  if (error) throw new AppError(500, "live_rankings_failed", error.message);
  return json({ ranking, entries });
}
