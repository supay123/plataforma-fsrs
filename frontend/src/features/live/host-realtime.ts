import { combineStatuses, HOST_EVENT_TYPES, openChannel, roomChannelName, ROOM_EVENT_TYPES, type ConnectionStatus, type HostEvent, type RealtimeClient, type RoomEvent } from "./realtime-core";

export const hostChannelName = (roomId: string) => `live-room-host:${roomId}`;

/** Conexión en vivo del anfitrión: el canal de la sala (con su presencia) y el suyo propio. */
export function subscribeAsHost(client: RealtimeClient, input: { roomId: string; userId: string; onRoomEvent: (event: RoomEvent) => void; onHostEvent: (event: HostEvent) => void; onStatusChange: (status: ConnectionStatus) => void }): () => void {
  const status = combineStatuses(2, input.onStatusChange);
  const closeRoom = openChannel<RoomEvent>(client, {
    topic: roomChannelName(input.roomId), eventTypes: ROOM_EVENT_TYPES, presence: { key: input.userId, role: "host" },
    onEvent: input.onRoomEvent, onStatusChange: status(0),
  });
  const closeHost = openChannel<HostEvent>(client, {
    topic: hostChannelName(input.roomId), eventTypes: HOST_EVENT_TYPES,
    onEvent: input.onHostEvent, onStatusChange: status(1),
  });
  return () => { closeRoom(); closeHost(); };
}
