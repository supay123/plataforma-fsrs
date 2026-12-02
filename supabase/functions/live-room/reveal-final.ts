import { requireProfile } from "../_shared/auth.ts";
import { RPCS } from "../_shared/database.constants.ts";
import { json, readJson } from "../_shared/errors.ts";
import { liveRoomTopic, rankLivePlayers } from "../_shared/live-room.ts";
import type { EdgeContext } from "../_shared/types.ts";
import { uuid } from "../_shared/validation.ts";
import type { RoomActionBody } from "./interfaces.ts";
import {
  broadcastLive,
  liveRpcFailure,
  loadHostRoom,
  loadPlayers,
} from "./room-access.ts";

/**
 * POST /live-room/rooms/reveal-final
 * El anfitrión terminó la animación del podio: cada estudiante ya puede ver su
 * puesto y sus puntos finales. Se puede repetir.
 */
export async function revealFinal(
  request: Request,
  context: EdgeContext,
): Promise<Response> {
  const host = await requireProfile(context, ["host"]);
  const body = await readJson<RoomActionBody>(request);
  const roomId = uuid(body.room_id, "room_id");
  await loadHostRoom(context, host, roomId);

  const { error } = await context.supabaseAdmin.rpc(RPCS.liveRevealFinal, {
    p_room_id: roomId,
    p_host_id: host.id,
  });
  if (error) throw liveRpcFailure(error);

  const ranked = rankLivePlayers(await loadPlayers(context, roomId));
  await broadcastLive(context, liveRoomTopic(roomId), "final_revealed", {
    results: Object.fromEntries(ranked.map((player) => [
      player.player_id,
      { points: player.points, position: player.position },
    ])),
  });
  return json({ status: "revealed" });
}
