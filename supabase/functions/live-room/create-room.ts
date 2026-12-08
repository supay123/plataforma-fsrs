import { requireProfile, writeAudit } from "../_shared/auth.ts";
import { RPCS } from "../_shared/database.constants.ts";
import { json, readJson } from "../_shared/errors.ts";
import { optionalIntegerInRange } from "../_shared/live-room.ts";
import type { EdgeContext } from "../_shared/types.ts";
import { boolean, uuid } from "../_shared/validation.ts";
import type { CreateRoomBody } from "./interfaces.ts";
import { liveRpcFailure, loadRoom, toRoomSummary } from "./room-access.ts";

/**
 * POST /live-room/rooms
 * El anfitrión abre una sala sobre un tema de su grupo: se sortean las
 * preguntas y se genera el código. Sin `question_count` son 10 (o las que
 * haya); sin `timer_seconds`, sin límite de tiempo; sin `allow_guests`, admite
 * invitados externos.
 */
export async function createRoom(
  request: Request,
  context: EdgeContext,
): Promise<Response> {
  const host = await requireProfile(context, ["host"], true);
  const body = await readJson<CreateRoomBody>(request);
  const topicId = uuid(body.topic_id, "topic_id");
  const questionCount = optionalIntegerInRange(
    body.question_count,
    "question_count",
    1,
    1000,
  );
  const timerSeconds = optionalIntegerInRange(
    body.timer_seconds,
    "timer_seconds",
    5,
    3600,
  );

  const allowGuests = body.allow_guests === undefined
    ? true
    : boolean(body.allow_guests, "allow_guests");

  const { data: roomId, error } = await context.supabaseAdmin.rpc(
    RPCS.liveCreateRoom,
    {
      p_host_id: host.id,
      p_topic_id: topicId,
      p_question_count: questionCount ?? undefined,
      p_timer_seconds: timerSeconds ?? undefined,
      p_allow_guests: allowGuests,
    },
  );
  if (error) throw liveRpcFailure(error);

  const room = await loadRoom(context, roomId);
  await writeAudit(context, host, "live.room_created", "live_room", room.id, {
    question_count: room.question_count,
    timer_seconds: room.timer_seconds,
  });
  return json({ room: toRoomSummary(room) }, 201);
}
