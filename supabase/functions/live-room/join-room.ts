import { requireProfile } from "../_shared/auth.ts";
import { RPCS, TABLES } from "../_shared/database.constants.ts";
import { AppError, json, readJson } from "../_shared/errors.ts";
import { liveHostTopic, normalizeLiveCode } from "../_shared/live-room.ts";
import { publicDisplayName } from "../_shared/ranking.ts";
import type { EdgeContext } from "../_shared/types.ts";
import type { JoinRoomBody } from "./interfaces.ts";
import {
  broadcastLive,
  liveRpcFailure,
  loadRoom,
  toRoomSummary,
} from "./room-access.ts";

/**
 * POST /live-room/rooms/join
 * Un estudiante entra con el código. Solo entran estudiantes del grupo del
 * anfitrión y solo antes de empezar; quien ya estaba dentro puede volver a
 * entrar en cualquier momento. Errores: `room_not_found`, `room_started`,
 * `not_in_group`, `already_in_other_room`.
 */
export async function joinRoom(
  request: Request,
  context: EdgeContext,
): Promise<Response> {
  const student = await requireProfile(context, ["student"], true);
  const body = await readJson<JoinRoomBody>(request);
  const code = normalizeLiveCode(body.code);

  const { data: names, error: namesError } = await context.supabaseAdmin
    .from(TABLES.profiles)
    .select("given_names,family_names")
    .eq("id", student.id)
    .single();
  if (namesError) {
    throw new AppError(500, "profile_lookup_failed", namesError.message);
  }
  const displayName = publicDisplayName(
    names.given_names,
    names.family_names,
    student.full_name,
  );

  const { data, error } = await context.supabaseAdmin.rpc(RPCS.liveJoinRoom, {
    p_code: code,
    p_player_id: student.id,
    p_display_name: displayName,
  });
  if (error) throw liveRpcFailure(error);
  const { room_id: roomId, rejoined } = data as {
    room_id: string;
    rejoined: boolean;
  };

  if (!rejoined) {
    await broadcastLive(context, liveHostTopic(roomId), "player_joined", {
      player_id: student.id,
      display_name: displayName,
      is_guest: false,
    });
  }
  return json({
    room: toRoomSummary(await loadRoom(context, roomId)),
    rejoined,
  });
}
