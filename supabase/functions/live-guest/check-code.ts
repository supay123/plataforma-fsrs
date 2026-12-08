import { TABLES } from "../_shared/database.constants.ts";
import { AppError, json, readJson } from "../_shared/errors.ts";
import { normalizeLiveCode } from "../_shared/live-room.ts";
import type { EdgeContext } from "../_shared/types.ts";
import { liveRpcFailure } from "../live-room/room-access.ts";
import type { CheckCodeBody } from "./interfaces.ts";

/**
 * POST /live-guest/check
 * Antes de pedir el nombre: dice si la sala del código existe, admite
 * invitados y todavía no empezó.
 */
export async function checkCode(
  request: Request,
  context: EdgeContext,
): Promise<Response> {
  const body = await readJson<CheckCodeBody>(request);
  const code = normalizeLiveCode(body.code);

  const { data: room, error } = await context.supabaseAdmin
    .from(TABLES.liveRooms)
    .select("status,allow_guests")
    .eq("code", code)
    .in("status", ["lobby", "question", "closing", "results"])
    .maybeSingle();
  if (error) throw new AppError(500, "live_room_lookup_failed", error.message);
  if (!room) throw liveRpcFailure({ message: "room_not_found" });
  if (!room.allow_guests) {
    throw liveRpcFailure({ message: "guests_not_allowed" });
  }
  if (room.status !== "lobby") {
    throw liveRpcFailure({ message: "room_started" });
  }
  return json({ code });
}
