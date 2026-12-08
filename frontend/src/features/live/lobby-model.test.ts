import { describe, expect, it } from "vitest";
import { connectedCount, emptyLobby, insideCount, lobbyLimit, lobbyReducer, NOTICE_DEDUPE_MS, type LobbyState } from "./lobby-model";

const player = (id: string, name: string, left = false) => ({ player_id: id, is_guest: false, display_name: name, left });
const joined = (id: string, name: string) => ({ type: "host_event" as const, event: { type: "player_joined" as const, payload: { player_id: id, is_guest: false, display_name: name } }, now: 0 });
const presence = (type: "presence_join" | "presence_leave", key: string, now = 0, role: "host" | "player" = "player") => ({ type: "room_event" as const, event: { type, key, role }, now });
const run = (state: LobbyState, ...actions: Parameters<typeof lobbyReducer>[1][]) => actions.reduce(lobbyReducer, state);

describe("lobbyReducer", () => {
  it("carga a los estudiantes del servidor sin los que ya salieron", () => {
    const state = run(emptyLobby, { type: "reset", players: [player("a", "Ana"), player("b", "Beto", true)] });
    expect(Object.keys(state.players)).toEqual(["a"]);
    expect(insideCount(state)).toBe(1);
  });

  it("avisa cuando alguien se conecta por la API", () => {
    const state = run(emptyLobby, joined("a", "Juanito"));
    expect(state.feed.map((entry) => entry.text)).toEqual(["Juanito se acaba de conectar"]);
    expect(insideCount(state)).toBe(1);
  });

  it("no repite el aviso cuando la presencia llega justo después del aviso de la API", () => {
    const state = run(emptyLobby, joined("a", "Juanito"), presence("presence_join", "a", 500));
    expect(state.feed).toHaveLength(1);
    expect(connectedCount(state)).toBe(1);
  });

  it("recuerda la presencia que llega antes que el aviso de la API", () => {
    const state = run(emptyLobby, presence("presence_join", "a"), joined("a", "Juanito"));
    expect(connectedCount(state)).toBe(1);
    expect(state.pendingOnline).toEqual([]);
  });

  it("avisa cuando alguien pierde la conexión y cuando la recupera", () => {
    const base = run(emptyLobby, joined("a", "Juanito"), presence("presence_join", "a"));
    const dropped = run(base, presence("presence_leave", "a", 10_000));
    expect(dropped.feed[0]!.text).toBe("Juanito se acaba de ir");
    expect(connectedCount(dropped)).toBe(0);
    expect(insideCount(dropped)).toBe(1);
    const back = run(dropped, presence("presence_join", "a", 20_000));
    expect(back.feed[0]!.text).toBe("Juanito se acaba de conectar");
    expect(connectedCount(back)).toBe(1);
  });

  it("quita de la lista a quien sale a propósito y lo avisa", () => {
    const state = run(emptyLobby, joined("a", "Juanito"), { type: "host_event", event: { type: "player_left", payload: { player_id: "a" } }, now: 10_000 });
    expect(insideCount(state)).toBe(0);
    expect(state.feed[0]!.text).toBe("Juanito se acaba de ir");
  });

  it("no repite el aviso de salida cuando la presencia se va justo después de salir", () => {
    const base = run(emptyLobby, joined("a", "Juanito"), presence("presence_join", "a", 100));
    const state = run(base,
      { type: "host_event", event: { type: "player_left", payload: { player_id: "a" } }, now: 10_000 },
      presence("presence_leave", "a", 10_000 + NOTICE_DEDUPE_MS - 1));
    expect(state.feed.filter((entry) => entry.kind === "left")).toHaveLength(1);
  });

  it("ignora la presencia del anfitrión", () => {
    const state = run(emptyLobby, joined("a", "Juanito"), presence("presence_join", "host-1", 0, "host"));
    expect(state.pendingOnline).toEqual([]);
    expect(connectedCount(state)).toBe(0);
  });

  it("al volver a pedir el estado conserva quién está conectado", () => {
    const base = run(emptyLobby, { type: "reset", players: [player("a", "Ana")] }, presence("presence_join", "a"));
    const state = run(base, { type: "reset", players: [player("a", "Ana"), player("b", "Beto")] });
    expect(state.players.a!.online).toBe(true);
    expect(state.players.b!.online).toBe(false);
  });

  it("guarda solo los avisos más recientes, el último primero", () => {
    let state = emptyLobby;
    for (let index = 0; index < 12; index++) state = run(state, joined(`p${index}`, `Alumno ${index}`));
    expect(state.feed).toHaveLength(8);
    expect(state.feed[0]!.text).toBe("Alumno 11 se acaba de conectar");
  });
});

describe("lobbyLimit", () => {
  const room = { lag_warning_students: 30, max_students: 60 };
  it("avisa solo al superar el umbral, no al igualarlo", () => {
    expect(lobbyLimit(30, room)).toBe("ok");
    expect(lobbyLimit(31, room)).toBe("lag_warning");
  });
  it("bloquea solo al superar el máximo, no al igualarlo", () => {
    expect(lobbyLimit(60, room)).toBe("lag_warning");
    expect(lobbyLimit(61, room)).toBe("too_many");
  });
});
