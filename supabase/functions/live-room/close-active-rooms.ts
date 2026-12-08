import { requireProfile } from "../_shared/auth.ts";
import { RPCS, TABLES } from "../_shared/database.constants.ts";
import { AppError, json } from "../_shared/errors.ts";
import { liveRoomTopic } from "../_shared/live-room.ts";
import type { EdgeContext } from "../_shared/types.ts";
import { broadcastLive, liveRpcFailure } from "./room-access.ts";

const OPEN_STATUSES = ["lobby", "question", "closing", "results", "finished"];

/**
 * POST /live-room/rooms/close-active
 * Cierra todas las salas abiertas del anfitrión: la salida de emergencia cuando
 * una sala quedó abierta sin pestaña (por ejemplo, se cerró el navegador).
 */
export async function closeActiveRooms(
  _request: Request,
  context: EdgeContext,
): Promise<Response> {
  const host = await requireProfile(context, ["host"]);
  const closed = await closeOpenRooms(context, host.id);
  return json({ status: "closed", closed });
}

/** Cierra las salas abiertas de un anfitrión, avisando a quienes están dentro. */
export async function closeOpenRooms(
  context: EdgeContext,
  hostId: string,
): Promise<number> {
  const { data: rooms, error } = await context.supabaseAdmin
    .from(TABLES.liveRooms)
    .select("id")
    .eq("host_id", hostId)
    .in("status", OPEN_STATUSES);
  if (error) throw new AppError(500, "live_room_lookup_failed", error.message);

  for (const room of rooms) {
    const { error: closeError } = await context.supabaseAdmin.rpc(
      RPCS.liveCloseRoom,
      { p_room_id: room.id, p_host_id: hostId },
    );
    if (closeError) throw liveRpcFailure(closeError);
    await broadcastLive(context, liveRoomTopic(room.id), "room_closed", {});
  }
  return rooms.length;
}
