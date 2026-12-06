import { combineStatuses, openChannel, roomChannelName, ROOM_EVENT_TYPES, type ConnectionStatus, type RealtimeClient, type RoomEvent } from "./realtime-core";

/**
 * Conexión en vivo del estudiante: solo el canal de la sala.
 *
 * Este módulo no importa nada del canal del anfitrión a propósito: el servidor
 * rechaza ese canal a los estudiantes, y un cliente que tuvo un canal rechazado
 * (`CHANNEL_ERROR`) deja de recibir en sus otros canales. Mantenerlo separado
 * hace imposible suscribirse a él por error desde una pantalla de estudiante.
 */
export function subscribeAsStudent(client: RealtimeClient, input: { roomId: string; userId: string; onEvent: (event: RoomEvent) => void; onStatusChange: (status: ConnectionStatus) => void }): () => void {
  const status = combineStatuses(1, input.onStatusChange);
  return openChannel<RoomEvent>(client, {
    topic: roomChannelName(input.roomId), eventTypes: ROOM_EVENT_TYPES, presence: { key: input.userId, role: "player" },
    onEvent: input.onEvent, onStatusChange: status(0),
  });
}
