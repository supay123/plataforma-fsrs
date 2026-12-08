import type { AnswerOption, LiveQuestion, PlayerRoomState, RoomStatus } from "./api";
import type { PlayerResult, RoomEvent } from "./realtime-core";

export interface StudentRoomModel {
  loaded: boolean;
  status: RoomStatus;
  position: number;
  questionCount: number;
  timerSeconds: number | null;
  startedAt: string | null;
  /** Hora del servidor cuando llegó la pregunta y hora de este navegador en ese momento: sirven para corregir el reloj. */
  serverNow: string | null;
  clockReceivedAt: number;
  question: LiveQuestion | null;
  myAnswer: AnswerOption | null;
  /** Lo que ganó en la última pregunta cerrada, con su total y su puesto. */
  result: PlayerResult | null;
  /** Su puesto final; solo existe cuando el anfitrión terminó el podio. */
  final: { points: number; position: number } | null;
  /** El anfitrión perdió la conexión (cerró la pestaña o se cayó). */
  hostAway: boolean;
  /** El anfitrión lo sacó de la sala antes de empezar. */
  removed: boolean;
}

export const initialStudentRoom: StudentRoomModel = {
  loaded: false, status: "lobby", position: 0, questionCount: 0, timerSeconds: null, startedAt: null, serverNow: null, clockReceivedAt: 0,
  question: null, myAnswer: null, result: null, final: null, hostAway: false, removed: false,
};

export type StudentRoomAction =
  | { type: "server_state"; state: PlayerRoomState; receivedAt: number }
  | { type: "event"; event: RoomEvent; playerId: string; now: number }
  | { type: "answered"; option: AnswerOption }
  | { type: "answer_failed" };

const STATUS_ORDER: Record<RoomStatus, number> = { lobby: 0, question: 1, closing: 2, results: 3, finished: 4, closed: 5 };

/** Una sala solo avanza: pregunta 1, sus resultados, pregunta 2, … hasta el final. */
function isBehind(position: number, status: RoomStatus, current: StudentRoomModel): boolean {
  return position < current.position || (position === current.position && STATUS_ORDER[status] < STATUS_ORDER[current.status]);
}

export function studentRoomReducer(model: StudentRoomModel, action: StudentRoomAction): StudentRoomModel {
  if (action.type === "answered") return { ...model, myAnswer: action.option };
  if (action.type === "answer_failed") return { ...model, myAnswer: null };

  if (action.type === "server_state") {
    const { state } = action;
    // Una respuesta del servidor puede llegar después de un aviso más nuevo; nunca debe hacer retroceder la pantalla.
    if (model.loaded && isBehind(state.room.current_position, state.room.status, model)) return model;
    return {
      ...model,
      loaded: true,
      status: state.room.status,
      position: state.room.current_position,
      questionCount: state.room.question_count,
      timerSeconds: state.room.timer_seconds,
      startedAt: state.room.question_started_at,
      serverNow: state.server_now,
      clockReceivedAt: action.receivedAt,
      question: state.question,
      myAnswer: state.my_answer,
      result: state.result,
      final: state.final,
    };
  }

  const { event, playerId, now } = action;
  switch (event.type) {
    case "question_opened": {
      const { payload } = event;
      // Solo una pregunta nueva la reemplaza: un aviso repetido no debe borrar la respuesta ya enviada.
      if (payload.position <= model.position) return model;
      return {
        ...model, loaded: true, status: "question", position: payload.position, questionCount: payload.question_count, timerSeconds: payload.timer_seconds,
        startedAt: payload.started_at, serverNow: payload.server_now, clockReceivedAt: now, question: payload.question, myAnswer: null, result: null,
      };
    }
    case "question_closed": {
      if (event.payload.position !== model.position) return model;
      const own = event.payload.results[playerId];
      return { ...model, status: "results", result: own ?? { is_correct: false, points_earned: 0, total_points: model.result?.total_points ?? 0, position: model.result?.position ?? 0, time_expired: false } };
    }
    // Estos tres avisos se muestran sin más datos, así que valen aunque lleguen antes del estado del servidor.
    case "room_finished": return model.status === "closed" ? model : { ...model, loaded: true, status: "finished" };
    case "final_revealed": return model.status === "closed" ? model : { ...model, loaded: true, status: "finished", final: event.payload.results[playerId] ?? null };
    case "room_closed": return { ...model, loaded: true, status: "closed" };
    case "player_removed": return event.payload.player_id === playerId ? { ...model, loaded: true, removed: true } : model;
    case "presence_leave": return event.role === "host" ? { ...model, hostAway: true } : model;
    case "presence_join": return event.role === "host" ? { ...model, hostAway: false } : model;
  }
}

export type StudentView = "loading" | "lobby" | "question" | "waiting" | "result" | "calculating" | "final" | "closed" | "removed";

/** Qué pantalla corresponde: el estudiante ya respondió → espera; la pregunta cerró → su resultado; terminó → espera el podio. */
export function studentView(model: StudentRoomModel): StudentView {
  if (model.removed) return "removed";
  if (!model.loaded) return "loading";
  switch (model.status) {
    case "lobby": return "lobby";
    case "question": return model.myAnswer ? "waiting" : "question";
    case "closing": return "waiting";
    case "results": return "result";
    case "finished": return model.final ? "final" : "calculating";
    case "closed": return "closed";
  }
}

/** Mientras la sala sigue en marcha, salir o recargar avisa; ya con su puesto final o cerrada, no. */
export const leaveGuardActive = (model: StudentRoomModel) => model.loaded && !model.removed && model.status !== "closed" && !(model.status === "finished" && model.final);

/** "La sala se cerró inesperadamente": el anfitrión se fue y la sala no terminó ni se cerró a propósito. */
export const showHostAway = (model: StudentRoomModel) => model.hostAway && !model.removed && model.status !== "closed" && !model.final;
