import { RPCS } from "../_shared/database.constants.ts";
import { AppError, json, readJson } from "../_shared/errors.ts";
import { liveHostTopic, normalizeLiveCode } from "../_shared/live-room.ts";
import type { EdgeContext } from "../_shared/types.ts";
import { requiredString } from "../_shared/validation.ts";
import {
  broadcastLive,
  liveRpcFailure,
  loadRoom,
  toRoomSummary,
} from "../live-room/room-access.ts";
import type { JoinAsGuestBody } from "./interfaces.ts";

const MAX_NAME_LENGTH = 20;

/**
 * POST /live-guest/join
 * Crea una cuenta temporal sin perfil y la mete en la sala con el nombre que
 * escribió. Responde su sesión. Errores: `room_not_found`, `room_started`,
 * `guests_not_allowed`, `name_taken`, `room_full`.
 */
export async function joinAsGuest(
  request: Request,
  context: EdgeContext,
): Promise<Response> {
  const body = await readJson<JoinAsGuestBody>(request);
  const code = normalizeLiveCode(body.code);
  const name = requiredString(body.name, "name", MAX_NAME_LENGTH);

  // Nadie escribe estas credenciales: solo sirven para abrir la sesión de aquí.
  const email = `${crypto.randomUUID()}@invitados.invalid`;
  const password = `${crypto.randomUUID()}Aa1`;
  const { data: created, error: createError } = await context.supabaseAdmin.auth
    .admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: { live_guest: true },
    });
  if (createError) {
    throw new AppError(500, "guest_creation_failed", createError.message);
  }
  const guestId = created.user.id;

  try {
    const { data, error } = await context.supabaseAdmin.rpc(RPCS.liveJoinRoom, {
      p_code: code,
      p_player_id: guestId,
      p_display_name: name,
    });
    if (error) throw liveRpcFailure(error);
    const { room_id: roomId } = data as { room_id: string };

    const { data: login, error: loginError } = await context.supabase.auth
      .signInWithPassword({ email, password });
    if (loginError || !login.session) {
      throw new AppError(500, "guest_creation_failed", "Unable to sign in.");
    }

    await broadcastLive(context, liveHostTopic(roomId), "player_joined", {
      player_id: guestId,
      display_name: name,
      is_guest: true,
    });
    return json({
      session: login.session,
      room: toRoomSummary(await loadRoom(context, roomId)),
    }, 201);
  } catch (failure) {
    await context.supabaseAdmin.auth.admin.deleteUser(guestId);
    throw failure;
  }
}
