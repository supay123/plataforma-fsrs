import { requireProfile } from "../_shared/auth.ts";
import { RPCS } from "../_shared/database.constants.ts";
import { json, readJson } from "../_shared/errors.ts";
import { liveRoomTopic } from "../_shared/live-room.ts";
import type { EdgeContext } from "../_shared/types.ts";
import { uuid } from "../_shared/validation.ts";
import type { RoomActionBody } from "./interfaces.ts";
import { broadcastLive, liveRpcFailure } from "./room-access.ts";

/**
 * POST /live-room/rooms/close
 * El anfitrión cierra la sala (al terminar o para abandonarla). Los estudiantes
 * dentro reciben el aviso. Se puede repetir.
 */
export async function closeRoom(
  request: Request,
  context: EdgeContext,
): Promise<Response> {
  const host = await requireProfile(context, ["host"]);
  const body = await readJson<RoomActionBody>(request);
  const roomId = uuid(body.room_id, "room_id");

  const { error } = await context.supabaseAdmin.rpc(RPCS.liveCloseRoom, {
    p_room_id: roomId,
    p_host_id: host.id,
  });
  if (error) throw liveRpcFailure(error);

  await broadcastLive(context, liveRoomTopic(roomId), "room_closed", {});
  return json({ status: "closed" });
}
