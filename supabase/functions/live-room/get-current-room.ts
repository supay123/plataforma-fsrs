import { requireProfile } from "../_shared/auth.ts";
import { TABLES } from "../_shared/database.constants.ts";
import { AppError, json } from "../_shared/errors.ts";
import type { EdgeContext } from "../_shared/types.ts";
import { isLiveGuest } from "./player-access.ts";
import { loadRoom, toRoomSummary } from "./room-access.ts";

// Una sala terminada cuenta mientras el anfitrión no la cierre.
const OPEN_STATUSES = ["lobby", "question", "closing", "results", "finished"];

/**
 * GET /live-room/rooms/current
 * La sala en la que está el usuario (el anfitrión que la dirige o el
 * estudiante o invitado que está dentro), o `null`. Sirve para ofrecer "Volver a la sala".
 */
export async function getCurrentRoom(
  _request: Request,
  context: EdgeContext,
): Promise<Response> {
  const user = isLiveGuest(context)
    ? { id: context.userClaims!.id, role: "guest" as const }
    : await requireProfile(context, ["host", "student"]);

  let roomId: string | null = null;
  if (user.role === "host") {
    const { data, error } = await context.supabaseAdmin
      .from(TABLES.liveRooms)
      .select("id")
      .eq("host_id", user.id)
      .in("status", OPEN_STATUSES)
      .maybeSingle();
    if (error) {
      throw new AppError(500, "live_room_lookup_failed", error.message);
    }
    roomId = data?.id ?? null;
  } else {
    const { data, error } = await context.supabaseAdmin
      .from(TABLES.liveRoomPlayers)
      .select("room_id,live_rooms!inner(status)")
      .eq("player_id", user.id)
      .is("left_at", null)
      .in("live_rooms.status", OPEN_STATUSES)
      .maybeSingle();
    if (error) {
      throw new AppError(500, "live_room_lookup_failed", error.message);
    }
    roomId = data?.room_id ?? null;
  }

  return json({
    room: roomId ? toRoomSummary(await loadRoom(context, roomId)) : null,
  });
}
