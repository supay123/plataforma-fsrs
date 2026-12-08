import { requireProfile } from "../_shared/auth.ts";
import { TABLES } from "../_shared/database.constants.ts";
import { AppError, json } from "../_shared/errors.ts";
import { rankLivePlayers } from "../_shared/live-room.ts";
import type { EdgeContext } from "../_shared/types.ts";
import { uuid } from "../_shared/validation.ts";
import {
  loadAnswerCounts,
  loadHostRoom,
  loadPlayers,
  loadQuestion,
  loadRoom,
  toPublicQuestion,
  toRoomSummary,
} from "./room-access.ts";
import { isLiveGuest } from "./player-access.ts";

/**
 * GET /live-room/rooms/state?room_id=
 * Estado completo de la sala para (re)pintar la pantalla al entrar, recargar o
 * reconectar. El anfitrión recibe además la lista de estudiantes, el conteo de
 * respuestas y, al cerrar una pregunta, la respuesta correcta y el ranking completo
 * (con el puesto que cada uno tenía antes de esa pregunta). El
 * estudiante recibe la pregunta sin respuesta correcta, lo que respondió y su
 * resultado; su puesto final solo cuando el anfitrión terminó el podio.
 */
export async function getRoomState(
  request: Request,
  context: EdgeContext,
): Promise<Response> {
  const user = isLiveGuest(context)
    ? { id: context.userClaims!.id, role: "guest" as const }
    : await requireProfile(context, ["host", "student"]);
  const roomId = uuid(
    new URL(request.url).searchParams.get("room_id"),
    "room_id",
  );
  const serverNow = new Date().toISOString();

  if (user.role === "host") {
    const room = await loadHostRoom(context, user, roomId);
    const hasQuestion = room.current_position > 0;
    const [
      players,
      question,
      { data: questionAnswers, error: answersError },
      answerCounts,
    ] = await Promise.all([
      loadPlayers(context, roomId),
      hasQuestion ? loadQuestion(context, roomId, room.current_position) : null,
      room.status === "results"
        ? context.supabaseAdmin
          .from(TABLES.liveRoomAnswers)
          .select("player_id,is_correct,points")
          .eq("room_id", roomId)
          .eq("position", room.current_position)
        : { data: [], error: null },
      hasQuestion
        ? loadAnswerCounts(context, roomId, room.current_position)
        : null,
    ]);
    const ranked = rankLivePlayers(players);
    if (answersError) {
      throw new AppError(500, "live_answers_failed", answersError.message);
    }
    const earnedByPlayer = new Map(
      questionAnswers.map((answer) => [answer.player_id, answer]),
    );
    const previousPositions = new Map(
      rankLivePlayers(players.map((player) => {
        const earned = earnedByPlayer.get(player.player_id);
        return {
          ...player,
          points: player.points - (earned?.points ?? 0),
          correct_count: player.correct_count - (earned?.is_correct ? 1 : 0),
        };
      })).map((player) => [player.player_id, player.position]),
    );
    const closed = room.status === "results" || room.status === "finished";
    return json({
      role: "host",
      server_now: serverNow,
      room: toRoomSummary(room),
      players: players.map((player) => ({
        player_id: player.player_id,
        display_name: player.display_name,
        is_guest: player.is_guest,
        left: player.left_at !== null,
      })),
      question: question && {
        ...toPublicQuestion(question),
        ...(closed
          ? {
            correct_option: question.correct_option,
            explanation: question.explanation,
          }
          : {}),
      },
      answer_counts: answerCounts,
      ranking: room.status === "results"
        ? ranked.map((player) => ({
          position: player.position,
          previous_position: previousPositions.get(player.player_id) ??
            player.position,
          display_name: player.display_name,
          is_guest: player.is_guest,
          points: player.points,
        }))
        : null,
      final_ranking: room.status === "finished"
        ? ranked.map((player) => ({
          position: player.position,
          display_name: player.display_name,
          is_guest: player.is_guest,
          points: player.points,
          correct_count: player.correct_count,
        }))
        : null,
    });
  }

  const room = await loadRoom(context, roomId);
  const players = await loadPlayers(context, roomId);
  const me = players.find((player) => player.player_id === user.id);
  if (!me) throw new AppError(404, "room_not_found", "Room not found.");
  const myPosition =
    rankLivePlayers(players).find((player) => player.player_id === user.id)!
      .position;

  const showsQuestion = room.status === "question" ||
    room.status === "closing" ||
    room.status === "results";
  const { data: answer, error } = showsQuestion
    ? await context.supabaseAdmin
      .from(TABLES.liveRoomAnswers)
      .select("selected_option,is_correct,points")
      .eq("room_id", roomId)
      .eq("position", room.current_position)
      .eq("player_id", user.id)
      .maybeSingle()
    : { data: null, error: null };
  if (error) throw new AppError(500, "live_answers_failed", error.message);

  return json({
    role: "player",
    server_now: serverNow,
    room: toRoomSummary(room),
    left: me.left_at !== null,
    question: showsQuestion
      ? toPublicQuestion(
        await loadQuestion(context, roomId, room.current_position),
      )
      : null,
    my_answer: answer?.selected_option ?? null,
    result: room.status === "results"
      ? {
        is_correct: answer?.is_correct ?? false,
        points_earned: answer?.points ?? 0,
        total_points: me.points,
        position: myPosition,
        time_expired: room.question_time_expired,
      }
      : null,
    final: room.revealed_at
      ? { points: me.points, position: myPosition }
      : null,
  });
}
