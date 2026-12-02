import { requireProfile } from "../_shared/auth.ts";
import { RPCS } from "../_shared/database.constants.ts";
import { json, readJson } from "../_shared/errors.ts";
import { liveHostTopic } from "../_shared/live-room.ts";
import type { EdgeContext } from "../_shared/types.ts";
import { uuid } from "../_shared/validation.ts";
import type { RoomActionBody } from "./interfaces.ts";
import { broadcastLive, liveRpcFailure } from "./room-access.ts";

/**
 * POST /live-room/rooms/leave
 * El estudiante sale de la sala. Antes de empezar desaparece de la lista; ya
 * empezada, sus puntos se conservan en el ranking final. Se puede repetir.
 */
export async function leaveRoom(
  request: Request,
  context: EdgeContext,
): Promise<Response> {
  const student = await requireProfile(context, ["student"]);
  const body = await readJson<RoomActionBody>(request);
  const roomId = uuid(body.room_id, "room_id");

  const { error } = await context.supabaseAdmin.rpc(RPCS.liveLeaveRoom, {
    p_room_id: roomId,
    p_player_id: student.id,
  });
  if (error) throw liveRpcFailure(error);

  await broadcastLive(context, liveHostTopic(roomId), "player_left", {
    player_id: student.id,
  });
  return json({ status: "left" });
}
