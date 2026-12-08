import { requireProfile } from "../_shared/auth.ts";
import { RPCS, TABLES } from "../_shared/database.constants.ts";
import { AppError, json, readJson } from "../_shared/errors.ts";
import {
  calculateLivePoints,
  liveRoomTopic,
  rankLivePlayers,
} from "../_shared/live-room.ts";
import type { EdgeContext } from "../_shared/types.ts";
import { uuid } from "../_shared/validation.ts";
import type { RoomActionBody } from "./interfaces.ts";
import {
  broadcastLive,
  liveRpcFailure,
  loadAnswerCounts,
  loadHostRoom,
  loadPlayers,
  loadQuestion,
  loadRoom,
} from "./room-access.ts";

const TOP_RANKING_SIZE = 5;

/**
 * POST /live-room/rooms/close-question
 * Cierra la pregunta actual (también antes de que termine su timer): calcula los
 * puntos con el reloj del servidor, los suma y avisa a la sala. En la última
 * pregunta termina la sala y guarda el ranking final. Si falla a medias se puede
 * repetir.
 */
export async function closeQuestion(
  request: Request,
  context: EdgeContext,
): Promise<Response> {
  const host = await requireProfile(context, ["host"]);
  const body = await readJson<RoomActionBody>(request);
  const roomId = uuid(body.room_id, "room_id");
  const room = await loadHostRoom(context, host, roomId);

  const { data: position, error: lockError } = await context.supabaseAdmin.rpc(
    RPCS.liveLockQuestion,
    { p_room_id: roomId, p_host_id: host.id },
  );
  if (lockError) throw liveRpcFailure(lockError);

  const { data: answers, error: answersError } = await context.supabaseAdmin
    .from(TABLES.liveRoomAnswers)
    .select("player_id,is_correct,elapsed_ms")
    .eq("room_id", roomId)
    .eq("position", position);
  if (answersError) {
    throw new AppError(500, "live_answers_failed", answersError.message);
  }
  const pointsByPlayer = new Map(answers.map((answer) => [
    answer.player_id,
    calculateLivePoints({
      isCorrect: answer.is_correct,
      elapsedSeconds: answer.elapsed_ms / 1000,
      timerSeconds: room.timer_seconds,
      settings: room,
    }),
  ]));

  const { data: applied, error: applyError } = await context.supabaseAdmin.rpc(
    RPCS.liveApplyPoints,
    {
      p_room_id: roomId,
      p_host_id: host.id,
      p_points: [...pointsByPlayer].map(([playerId, points]) => ({
        player_id: playerId,
        points,
      })),
    },
  );
  if (applyError) throw liveRpcFailure(applyError);
  const { finished } = applied as {
    finished: boolean;
    ranking_id: string | null;
  };

  const [lockedRoom, players, question, answerCounts] = await Promise.all([
    loadRoom(context, roomId),
    loadPlayers(context, roomId),
    loadQuestion(context, roomId, position),
    loadAnswerCounts(context, roomId, position),
  ]);
  const ranked = rankLivePlayers(players);
  const hostView = {
    finished,
    position,
    correct_option: question.correct_option,
    explanation: question.explanation,
    answer_counts: answerCounts,
    ranking_top: finished ? null : ranked.slice(0, TOP_RANKING_SIZE).map(
      ({ display_name, is_guest, points, position: place }) => ({
        position: place,
        display_name,
        is_guest,
        points,
      }),
    ),
    final_ranking: finished
      ? ranked.map((
        { display_name, is_guest, points, correct_count, position: place },
      ) => ({
        position: place,
        display_name,
        is_guest,
        points,
        correct_count,
      }))
      : null,
  };

  if (finished) {
    // Los estudiantes esperan hasta que el anfitrión termine la animación del podio.
    await broadcastLive(context, liveRoomTopic(roomId), "room_finished", {});
  } else {
    const answeredCorrectly = new Set(
      answers.filter((answer) => answer.is_correct).map((answer) =>
        answer.player_id
      ),
    );
    await broadcastLive(context, liveRoomTopic(roomId), "question_closed", {
      position,
      results: Object.fromEntries(ranked.map((player) => [
        player.player_id,
        {
          is_correct: answeredCorrectly.has(player.player_id),
          points_earned: pointsByPlayer.get(player.player_id) ?? 0,
          total_points: player.points,
          position: player.position,
          time_expired: lockedRoom.question_time_expired,
        },
      ])),
    });
  }
  return json(hostView);
}
