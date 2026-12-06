import type { QueryClient } from "@tanstack/react-query";

export const currentRoomQueryKey = ["live-current-room"] as const;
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
