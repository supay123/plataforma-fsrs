import { describe, expect, it, vi } from "vitest";
import { subscribeAsHost } from "./host-realtime";
import type { RealtimeClient, RoomEvent } from "./realtime-core";
import { subscribeAsStudent } from "./student-realtime";

type Listener = (payload: never) => void;
function fakeClient() {
  const channels = new Map<string, { options: unknown; listeners: Map<string, Listener>; status?: (status: string) => void; tracked?: unknown }>();
  const client = {
    channel: (topic: string, options: unknown) => {
      const entry = { options, listeners: new Map<string, Listener>() } as ReturnType<typeof channels.get> & object;
      channels.set(topic, entry);
      const channel = {
        on: (kind: string, filter: { event: string }, callback: Listener) => { entry.listeners.set(`${kind}:${filter.event}`, callback); return channel; },
        subscribe: (callback: (status: string) => void) => { entry.status = callback; return channel; },
        track: (payload: unknown) => { entry.tracked = payload; return Promise.resolve("ok"); },
      };
      return channel;
    },
    removeChannel: vi.fn(() => Promise.resolve("ok")),
  };
  return { client: client as unknown as RealtimeClient, channels, removeChannel: client.removeChannel };
}
const noop = () => undefined;

describe("subscribeAsStudent", () => {
  it("solo abre el canal de la sala, nunca el del anfitrión", () => {
    const { client, channels } = fakeClient();
    subscribeAsStudent(client, { roomId: "r1", userId: "u1", onEvent: noop, onStatusChange: noop });
    expect([...channels.keys()]).toEqual(["live-room:r1"]);
  });

  it("abre el canal como privado y con su id como clave de presencia", () => {
    const { client, channels } = fakeClient();
    subscribeAsStudent(client, { roomId: "r1", userId: "u1", onEvent: noop, onStatusChange: noop });
    expect(channels.get("live-room:r1")!.options).toEqual({ config: { private: true, presence: { key: "u1" } } });
  });

  it("entrega los eventos de la sala y escucha solo los suyos", () => {
    const { client, channels } = fakeClient();
    const events: RoomEvent[] = [];
    subscribeAsStudent(client, { roomId: "r1", userId: "u1", onEvent: (event) => events.push(event), onStatusChange: noop });
    const listeners = channels.get("live-room:r1")!.listeners;
    expect([...listeners.keys()].sort()).toEqual(["broadcast:final_revealed", "broadcast:player_removed", "broadcast:question_closed", "broadcast:question_opened", "broadcast:room_closed", "broadcast:room_finished", "presence:join", "presence:leave"]);
    listeners.get("broadcast:room_closed")!({ payload: {} } as never);
    expect(events).toEqual([{ type: "room_closed", payload: {} }]);
  });

  it("traduce la presencia: quién entra o sale y con qué rol", () => {
    const { client, channels } = fakeClient();
    const events: RoomEvent[] = [];
    subscribeAsStudent(client, { roomId: "r1", userId: "u1", onEvent: (event) => events.push(event), onStatusChange: noop });
    const listeners = channels.get("live-room:r1")!.listeners;
    listeners.get("presence:leave")!({ key: "host-1", leftPresences: [{ role: "host" }] } as never);
    listeners.get("presence:join")!({ key: "u2", newPresences: [] } as never);
    expect(events).toEqual([{ type: "presence_leave", key: "host-1", role: "host" }, { type: "presence_join", key: "u2", role: "player" }]);
  });

  it("marca su presencia al conectarse y avisa si el canal se cae", () => {
    const { client, channels } = fakeClient();
    const statuses: string[] = [];
    subscribeAsStudent(client, { roomId: "r1", userId: "u1", onEvent: noop, onStatusChange: (status) => statuses.push(status) });
    const channel = channels.get("live-room:r1")!;
    channel.status!("SUBSCRIBED");
    expect(channel.tracked).toEqual({ role: "player" });
    channel.status!("CHANNEL_ERROR");
    channel.status!("SUBSCRIBED");
    expect(statuses).toEqual(["connecting", "connected", "disconnected", "connected"]);
  });

  it("cierra su canal al cancelar la suscripción", () => {
    const { client, removeChannel } = fakeClient();
    subscribeAsStudent(client, { roomId: "r1", userId: "u1", onEvent: noop, onStatusChange: noop })();
    expect(removeChannel).toHaveBeenCalledTimes(1);
  });
});

describe("subscribeAsHost", () => {
  it("abre el canal de la sala y el suyo, y cierra ambos", () => {
    const { client, channels, removeChannel } = fakeClient();
    const close = subscribeAsHost(client, { roomId: "r1", userId: "h1", onRoomEvent: noop, onHostEvent: noop, onStatusChange: noop });
    expect([...channels.keys()].sort()).toEqual(["live-room-host:r1", "live-room:r1"]);
    expect(channels.get("live-room-host:r1")!.options).toEqual({ config: { private: true } });
    close();
    expect(removeChannel).toHaveBeenCalledTimes(2);
  });

  it("está conectado solo cuando ambos canales lo están", () => {
    const { client, channels } = fakeClient();
    const statuses: string[] = [];
    subscribeAsHost(client, { roomId: "r1", userId: "h1", onRoomEvent: noop, onHostEvent: noop, onStatusChange: (status) => statuses.push(status) });
    channels.get("live-room:r1")!.status!("SUBSCRIBED");
    expect(statuses.at(-1)).toBe("connecting");
    channels.get("live-room-host:r1")!.status!("SUBSCRIBED");
    expect(statuses.at(-1)).toBe("connected");
    channels.get("live-room-host:r1")!.status!("TIMED_OUT");
    expect(statuses.at(-1)).toBe("disconnected");
  });

  it("entrega los avisos propios del anfitrión", () => {
    const { client, channels } = fakeClient();
    const events: unknown[] = [];
    subscribeAsHost(client, { roomId: "r1", userId: "h1", onRoomEvent: noop, onHostEvent: (event) => events.push(event), onStatusChange: noop });
    channels.get("live-room-host:r1")!.listeners.get("broadcast:player_joined")!({ payload: { player_id: "p1", is_guest: false, display_name: "Ana P. L." } } as never);
    expect(events).toEqual([{ type: "player_joined", payload: { player_id: "p1", is_guest: false, display_name: "Ana P. L." } }]);
  });
});
