import "@supabase/functions-js/edge-runtime.d.ts";
import { withAppSupabase } from "../_shared/server.ts";
import { handle } from "../_shared/errors.ts";
import { routeRequest } from "../_shared/router.ts";
import { closeQuestion } from "./close-question.ts";
import { closeActiveRooms } from "./close-active-rooms.ts";
import { closeRoom } from "./close-room.ts";
import { createRoom } from "./create-room.ts";
import { deleteRanking } from "./delete-ranking.ts";
import { getCurrentRoom } from "./get-current-room.ts";
import { getRankingEntries } from "./get-ranking-entries.ts";
import { getRoomState } from "./get-room-state.ts";
import { getLiveSettings } from "./get-settings.ts";
import { joinRoom } from "./join-room.ts";
import { leaveRoom } from "./leave-room.ts";
import { listRankings } from "./list-rankings.ts";
import { nextQuestion } from "./next-question.ts";
import { questionCounts } from "./question-counts.ts";
import { removePlayer } from "./remove-player.ts";
import { revealFinal } from "./reveal-final.ts";
import { saveLiveSettings } from "./save-settings.ts";
import { startRoom } from "./start-room.ts";
import { submitAnswer } from "./submit-answer.ts";

// Modo en vivo (salas al estilo Kahoot). La configuración de cada institución
// se crea sola (trigger) y viene desactivada.
//   GET /live-room/settings  configuración de la institución (admin, anfitrión, estudiante)
//   PUT /live-room/settings  modifica la configuración (admin)
//   GET /live-room/question-counts?course_id=  preguntas por tema de un curso (anfitrión)
//   POST /live-room/rooms                abre una sala (anfitrión)
//   GET  /live-room/rooms/current        la sala en la que está el usuario (anfitrión, estudiante)
//   GET  /live-room/rooms/state          estado completo de la sala (anfitrión, estudiante)
//   POST /live-room/rooms/join           entra con el código (estudiante)
//   POST /live-room/rooms/leave          sale de la sala (estudiante)
//   POST /live-room/rooms/start          empieza el cuestionario (anfitrión)
//   POST /live-room/rooms/remove-player saca a un estudiante antes de empezar (anfitrión)
//   POST /live-room/rooms/answer         responde la pregunta abierta (estudiante)
//   POST /live-room/rooms/close-question cierra la pregunta y suma puntos (anfitrión)
//   POST /live-room/rooms/next-question  abre la siguiente pregunta (anfitrión)
//   POST /live-room/rooms/reveal-final   muestra a los estudiantes su puesto final (anfitrión)
//   POST /live-room/rooms/close          cierra la sala (anfitrión)
//   POST /live-room/rooms/close-active   cierra todas las salas abiertas del anfitrión
//   GET  /live-room/rankings             resultados finales del anfitrión
//   GET  /live-room/rankings/entries     estudiantes de un resultado final
//   DELETE /live-room/rankings?id=       borra un resultado final (anfitrión)
export default {
  fetch: withAppSupabase(
    { auth: "user" },
    (request, context) =>
      handle(() =>
        routeRequest(request, context, "live-room", {
          "GET /settings": getLiveSettings,
          "PUT /settings": saveLiveSettings,
          "GET /question-counts": questionCounts,
          "POST /rooms": createRoom,
          "GET /rooms/current": getCurrentRoom,
          "GET /rooms/state": getRoomState,
          "POST /rooms/join": joinRoom,
          "POST /rooms/leave": leaveRoom,
          "POST /rooms/start": startRoom,
          "POST /rooms/remove-player": removePlayer,
          "POST /rooms/answer": submitAnswer,
          "POST /rooms/close-question": closeQuestion,
          "POST /rooms/next-question": nextQuestion,
          "POST /rooms/reveal-final": revealFinal,
          "POST /rooms/close": closeRoom,
          "POST /rooms/close-active": closeActiveRooms,
          "GET /rankings": listRankings,
          "GET /rankings/entries": getRankingEntries,
          "DELETE /rankings": deleteRanking,
        })
      ),
  ),
};
