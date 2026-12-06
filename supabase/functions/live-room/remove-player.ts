import { requireProfile } from "../_shared/auth.ts";
import { RPCS } from "../_shared/database.constants.ts";
import { AppError, json, readJson } from "../_shared/errors.ts";
import { liveHostTopic, liveRoomTopic } from "../_shared/live-room.ts";
import type { EdgeContext } from "../_shared/types.ts";
import { uuid } from "../_shared/validation.ts";
import type { RemovePlayerBody } from "./interfaces.ts";
import { broadcastLive, liveRpcFailure, loadHostRoom } from "./room-access.ts";

/**
 * POST /live-room/rooms/remove-player
 * El anfitrión saca a un estudiante de la sala antes de empezar. Reutiliza la
 * salida del propio estudiante (en el lobby borra su fila) y avisa a la sala
 * para que su pantalla lo sepa.
 */
export async function removePlayer(
  request: Request,
  context: EdgeContext,
): Promise<Response> {
  const host = await requireProfile(context, ["host"]);
  const body = await readJson<RemovePlayerBody>(request);
  const roomId = uuid(body.room_id, "room_id");
  const playerId = uuid(body.player_id, "player_id");

  const room = await loadHostRoom(context, host, roomId);
  if (room.status !== "lobby") {
    throw new AppError(
      409,
      "room_started",
      "Students can only be removed before the room starts.",
    );
  }
  const { error } = await context.supabaseAdmin.rpc(RPCS.liveLeaveRoom, {
    p_room_id: roomId,
    p_player_id: playerId,
  });
  if (error) throw liveRpcFailure(error);

  await broadcastLive(context, liveRoomTopic(roomId), "player_removed", {
    player_id: playerId,
  });
  await broadcastLive(context, liveHostTopic(roomId), "player_left", {
    player_id: playerId,
  });
  return json({ status: "removed" });
}
