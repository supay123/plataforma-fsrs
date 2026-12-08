import { requireProfile } from "../_shared/auth.ts";
import { RPCS } from "../_shared/database.constants.ts";
import { json, readJson } from "../_shared/errors.ts";
import type { EdgeContext } from "../_shared/types.ts";
import { uuid } from "../_shared/validation.ts";
import type { RoomActionBody } from "./interfaces.ts";
import { liveRpcFailure, openCurrentQuestion } from "./room-access.ts";

/** POST /live-room/rooms/next-question — pasa de los resultados a la siguiente pregunta. */
export async function nextQuestion(
  request: Request,
  context: EdgeContext,
): Promise<Response> {
  const host = await requireProfile(context, ["host"]);
  const body = await readJson<RoomActionBody>(request);
  const roomId = uuid(body.room_id, "room_id");

  // La función SQL ya comprueba que la sala sea de este anfitrión.
  const { error } = await context.supabaseAdmin.rpc(RPCS.liveNextQuestion, {
    p_room_id: roomId,
    p_host_id: host.id,
  });
  if (error) throw liveRpcFailure(error);

  return json(await openCurrentQuestion(context, roomId));
}
