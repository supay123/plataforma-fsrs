import { RPCS, TABLES } from "../_shared/database.constants.ts";
import type { Database, Json } from "../_shared/database.types.ts";
import { AppError } from "../_shared/errors.ts";
import { liveRoomTopic } from "../_shared/live-room.ts";
import type { AppProfile, EdgeContext } from "../_shared/types.ts";

export type LiveRoomRow = Database["public"]["Tables"]["live_rooms"]["Row"];
export type LiveRoomQuestionRow =
  Database["public"]["Tables"]["live_room_questions"]["Row"];
export type LivePlayerRow =
  Database["public"]["Tables"]["live_room_players"]["Row"];

// Los códigos que lanzan las funciones SQL (`raise exception '<código>'`).
const SQL_FAILURES: Record<string, { status: number; message: string }> = {
  forbidden: { status: 403, message: "Not allowed." },
  live_disabled: {
    status: 403,
    message: "Live mode is disabled for this college.",
  },
  topic_not_available: {
    status: 404,
    message: "The topic is not available for this host.",
  },
  not_enough_questions: {
    status: 409,
    message: "The topic does not have enough active questions.",
  },
  invalid_question_count: {
    status: 400,
    message: "The number of questions must be at least 1.",
  },
  host_has_active_room: {
    status: 409,
    message: "The host already has an active room.",
  },
  room_not_found: { status: 404, message: "Room not found." },
  not_in_group: {
    status: 403,
    message: "The student does not belong to the room's group.",
  },
  already_in_other_room: {
    status: 409,
    message: "The student is already inside another room.",
  },
  room_started: { status: 409, message: "The room already started." },
  guests_not_allowed: {
    status: 403,
    message: "The room does not admit external guests.",
  },
  name_taken: {
    status: 409,
    message: "Another player already uses that name.",
  },
  room_full: { status: 409, message: "The room is full." },
  invalid_state: {
    status: 409,
    message: "The room is not in a state that allows this action.",
  },
  no_players: { status: 409, message: "There are no students in the room." },
  too_many_students: {
    status: 409,
    message: "There are more students than the room limit.",
  },
  not_in_room: { status: 403, message: "The student is not inside the room." },
  question_closed: {
    status: 409,
    message: "The question is no longer accepting answers.",
  },
  already_answered: {
    status: 409,
    message: "The question was already answered.",
  },
  code_generation_failed: {
    status: 500,
    message: "Unable to generate a room code.",
  },
};

/** Traduce el error de una función SQL del modo en vivo a la respuesta del endpoint. */
export function liveRpcFailure(
  error: { message?: string },
  details?: Record<string, Json | undefined>,
): AppError {
  const message = error.message ?? "";
  const code = Object.keys(SQL_FAILURES).find((key) => message.includes(key));
  if (!code) return new AppError(500, "live_room_failed", message);
  const failure = SQL_FAILURES[code]!;
  return new AppError(failure.status, code, failure.message, details);
}

export async function loadRoom(
  context: EdgeContext,
  roomId: string,
): Promise<LiveRoomRow> {
  const { data, error } = await context.supabaseAdmin
    .from(TABLES.liveRooms)
    .select("*")
    .eq("id", roomId)
    .maybeSingle();
  if (error) throw new AppError(500, "live_room_lookup_failed", error.message);
  if (!data) throw new AppError(404, "room_not_found", "Room not found.");
  return data;
}

/** Sala del anfitrión; si es de otro, responde igual que si no existiera. */
export async function loadHostRoom(
  context: EdgeContext,
  host: AppProfile,
  roomId: string,
): Promise<LiveRoomRow> {
  const room = await loadRoom(context, roomId);
  if (room.host_id !== host.id) {
    throw new AppError(404, "room_not_found", "Room not found.");
  }
  return room;
}

export async function loadPlayers(
  context: EdgeContext,
  roomId: string,
): Promise<LivePlayerRow[]> {
  const { data, error } = await context.supabaseAdmin
    .from(TABLES.liveRoomPlayers)
    .select("*")
    .eq("room_id", roomId);
  if (error) throw new AppError(500, "live_players_failed", error.message);
  return data;
}

export async function loadQuestion(
  context: EdgeContext,
  roomId: string,
  position: number,
): Promise<LiveRoomQuestionRow> {
  const { data, error } = await context.supabaseAdmin
    .from(TABLES.liveRoomQuestions)
    .select("*")
    .eq("room_id", roomId)
    .eq("position", position)
    .maybeSingle();
  if (error) throw new AppError(500, "live_question_failed", error.message);
  if (!data) {
    throw new AppError(404, "question_not_found", "Question not found.");
  }
  return data;
}

/** Pregunta tal como la ven los estudiantes: sin la respuesta correcta. */
export function toPublicQuestion(question: LiveRoomQuestionRow) {
  return {
    position: question.position,
    statement: question.statement,
    options: {
      A: question.option_a,
      B: question.option_b,
      C: question.option_c,
      D: question.option_d,
    },
  };
}

export function toRoomSummary(room: LiveRoomRow) {
  return {
    id: room.id,
    code: room.code,
    status: room.status,
    topic_name: room.topic_name,
    question_count: room.question_count,
    timer_seconds: room.timer_seconds,
    allow_guests: room.allow_guests,
    current_position: room.current_position,
    question_started_at: room.question_started_at,
    max_students: room.max_students,
    lag_warning_students: room.lag_warning_students,
    started_at: room.started_at,
    finished_at: room.finished_at,
    revealed_at: room.revealed_at,
  };
}

/** Conteo de respuestas de la pregunta: por alternativa y cuántos respondieron. */
export async function loadAnswerCounts(
  context: EdgeContext,
  roomId: string,
  position: number,
): Promise<Json> {
  const { data, error } = await context.supabaseAdmin.rpc(
    RPCS.liveAnswerCounts,
    { p_room_id: roomId, p_position: position },
  );
  if (error) throw new AppError(500, "live_counts_failed", error.message);
  return data;
}

/** El aviso en vivo es un extra: si falla, la acción ya hecha no se deshace. */
export async function broadcastLive(
  context: EdgeContext,
  topic: string,
  event: string,
  payload: Json,
): Promise<void> {
  const { error } = await context.supabaseAdmin.rpc(RPCS.liveBroadcast, {
    p_topic: topic,
    p_event: event,
    p_payload: payload,
  });
  if (error) console.error("Live broadcast failed", event, error.message);
}

/**
 * Avisa a toda la sala de la pregunta recién abierta (al empezar y en cada
 * "siguiente") y devuelve lo que la pantalla del anfitrión necesita.
 */
export async function openCurrentQuestion(
  context: EdgeContext,
  roomId: string,
) {
  const room = await loadRoom(context, roomId);
  // Las consultas independientes van a la vez: cada ida y vuelta es espera para la sala.
  const [row, answerCounts] = await Promise.all([
    loadQuestion(context, roomId, room.current_position),
    loadAnswerCounts(context, roomId, room.current_position),
  ]);
  const question = toPublicQuestion(row);
  const serverNow = new Date().toISOString();
  await broadcastLive(context, liveRoomTopic(roomId), "question_opened", {
    position: room.current_position,
    question_count: room.question_count,
    timer_seconds: room.timer_seconds,
    started_at: room.question_started_at,
    server_now: serverNow,
    question,
  });
  return {
    room: toRoomSummary(room),
    question,
    answer_counts: answerCounts,
    server_now: serverNow,
  };
}
