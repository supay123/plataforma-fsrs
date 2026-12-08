import type { QueryClient } from "@tanstack/react-query";
import { getCurrentRoom, type OpenedQuestion, type RoomState } from "./api";

export const currentRoomQueryKey = ["live-current-room"] as const;
/**
 * La sala puede haberse cerrado desde otra pestaña o por otra persona, sin que esta se entere: lo guardado
 * nunca se da por vigente y se vuelve a preguntar cada vez que una pantalla lo necesita.
 */
export const currentRoomQuery = { queryKey: currentRoomQueryKey, queryFn: () => getCurrentRoom(), staleTime: 0 };
/** Estado de una sala; lo usan el anfitrión y el estudiante (cada uno en su propio navegador). */
export const roomStateQueryKey = (roomId: string) => ["live-room-state", roomId] as const;
export const savedRankingsQueryKey = ["live-saved-rankings"] as const;
export const savedRankingQueryKey = (rankingId: string) => ["live-saved-ranking", rankingId] as const;

/**
 * Tras cualquier acción que cambia el estado de la sala (empezar, cerrar o abrir una pregunta, cerrarla)
 * hay que refrescar las consultas: la sala actual decide qué pantalla se muestra y el estado trae los
 * datos de esa pantalla. Si solo se refresca la primera, la pantalla nueva arranca con el estado viejo.
 */
export function refreshHostRoom(client: QueryClient, roomId: string) {
  return Promise.all([
    client.invalidateQueries({ queryKey: currentRoomQueryKey }),
    client.invalidateQueries({ queryKey: roomStateQueryKey(roomId) }),
    // Al terminar una prueba se guarda su resultado: la lista de resultados anteriores debe incluirlo.
    client.invalidateQueries({ queryKey: savedRankingsQueryKey }),
  ]);
}

/**
 * Abrir una pregunta ya devuelve todo lo que su pantalla necesita: se pinta con esa respuesta, sin
 * esperar a pedir el estado (en producción esos pedidos de más son la espera entre preguntas).
 */
export function showOpenedQuestion(client: QueryClient, opened: OpenedQuestion) {
  client.setQueryData<RoomState>(roomStateQueryKey(opened.room.id), (previous) => previous?.role === "host"
    ? { ...previous, server_now: opened.server_now, room: opened.room, question: opened.question, answer_counts: opened.answer_counts, ranking: null, final_ranking: null }
    : previous);
  client.setQueryData(currentRoomQueryKey, opened.room);
}
