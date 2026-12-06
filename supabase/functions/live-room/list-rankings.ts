import { requireProfile } from "../_shared/auth.ts";
import { TABLES } from "../_shared/database.constants.ts";
import { AppError, json } from "../_shared/errors.ts";
import type { EdgeContext } from "../_shared/types.ts";

const RANKINGS_LIMIT = 50;

/** GET /live-room/rankings — resultados finales de las salas del anfitrión, del más reciente al más antiguo. */
export async function listRankings(
  _request: Request,
  context: EdgeContext,
): Promise<Response> {
  const host = await requireProfile(context, ["host"]);
  const { data, error } = await context.supabaseAdmin
    .from(TABLES.liveRankings)
    .select(
      "id,room_code,topic_name,question_count,timer_seconds,player_count,created_at",
    )
    .eq("host_id", host.id)
    .order("created_at", { ascending: false })
    .limit(RANKINGS_LIMIT);
  if (error) throw new AppError(500, "live_rankings_failed", error.message);
  return json({ rankings: data });
}
