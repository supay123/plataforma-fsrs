import { describe, expect, it } from "vitest";
import type { LiveQuestion, PlayerRoomState, RoomSummary } from "./api";
import type { RoomEvent } from "./realtime-core";
import { initialStudentRoom, leaveGuardActive, showHostAway, studentRoomReducer, studentView, type StudentRoomAction, type StudentRoomModel } from "./student-room-model";

const ME = "me";
const question = (position: number): LiveQuestion => ({ position, statement: `Pregunta ${position}`, options: { A: "a", B: "b", C: "c", D: "d" } });
const summary = (changes: Partial<RoomSummary> = {}): RoomSummary => ({
  id: "r1", code: "AS3-KJ34", status: "lobby", topic_name: "Fracciones", question_count: 3, timer_seconds: null, current_position: 0, question_started_at: null,
  max_students: 60, lag_warning_students: 30, allow_guests: true, started_at: null, finished_at: null, revealed_at: null, ...changes,
});
const server = (room: Partial<RoomSummary>, rest: Partial<PlayerRoomState> = {}): StudentRoomAction => ({
  type: "server_state", receivedAt: 5, state: { role: "player", server_now: "2026-12-02T10:00:00Z", room: summary(room), left: false, question: null, my_answer: null, result: null, final: null, ...rest },
});
const event = (e: RoomEvent, now = 10): StudentRoomAction => ({ type: "event", event: e, playerId: ME, now });
const opened = (position: number): RoomEvent => ({ type: "question_opened", payload: { position, question_count: 3, timer_seconds: 30, started_at: "2026-12-02T10:00:05Z", server_now: "2026-12-02T10:00:05Z", question: question(position) } });
const closed = (position: number, mine = { is_correct: true, points_earned: 980, total_points: 980, position: 1, time_expired: false }): RoomEvent => ({ type: "question_closed", payload: { position, results: { [ME]: mine, other: { is_correct: false, points_earned: 0, total_points: 0, position: 2, time_expired: false } } } });
const run = (...actions: StudentRoomAction[]): StudentRoomModel => actions.reduce(studentRoomReducer, initialStudentRoom);

describe("studentView", () => {
  it("mientras no se conoce el estado: cargando", () => expect(studentView(initialStudentRoom)).toBe("loading"));
  it("sala sin empezar: espera", () => expect(studentView(run(server({ status: "lobby" })))).toBe("lobby"));
  it("pregunta abierta sin responder: la pregunta", () => expect(studentView(run(server({ status: "question", current_position: 1 }, { question: question(1) })))).toBe("question"));
  it("al responder: espera los resultados", () => expect(studentView(run(event(opened(1)), { type: "answered", option: "B" }))).toBe("waiting"));
  it("pregunta cerrándose: espera", () => expect(studentView(run(server({ status: "closing", current_position: 1 }, { question: question(1) })))).toBe("waiting"));
  it("pregunta cerrada: su resultado", () => expect(studentView(run(event(opened(1)), event(closed(1))))).toBe("result"));
  it("terminó pero el anfitrión no mostró el podio: calculando", () => expect(studentView(run(server({ status: "finished", current_position: 3 })))).toBe("calculating"));
  it("podio mostrado: su puesto final", () => expect(studentView(run(server({ status: "finished", current_position: 3 }, { final: { points: 2000, position: 1 } })))).toBe("final"));
  it("el anfitrión lo saca: solo si el aviso es para él", () => {
    expect(studentView(run(event({ type: "player_removed", payload: { player_id: ME } })))).toBe("removed");
    expect(studentView(run(event(opened(1)), event({ type: "player_removed", payload: { player_id: "otro" } })))).toBe("question");
  });
  it("sala cerrada", () => expect(studentView(run(event({ type: "room_closed", payload: {} })))).toBe("closed"));
});

describe("avisos en vivo", () => {
  it("una pregunta nueva borra la respuesta y el resultado anteriores", () => {
    const model = run(event(opened(1)), { type: "answered", option: "A" }, event(closed(1)), event(opened(2)));
    expect(model.position).toBe(2);
    expect(model.myAnswer).toBeNull();
    expect(model.result).toBeNull();
    expect(model.question?.statement).toBe("Pregunta 2");
  });

  it("toma de los resultados solo los propios", () => {
    const model = run(event(opened(1)), event(closed(1, { is_correct: false, points_earned: 0, total_points: 0, position: 4, time_expired: false })));
    expect(model.result).toEqual({ is_correct: false, points_earned: 0, total_points: 0, position: 4, time_expired: false });
  });

  it("ignora los resultados de otra pregunta", () => expect(run(event(opened(2)), event(closed(1))).status).toBe("question"));

  it("ignora una pregunta repetida o más vieja", () => {
    const model = run(event(opened(2)), { type: "answered", option: "C" }, event(opened(2)), event(opened(1)));
    expect(model.position).toBe(2);
    expect(model.myAnswer).toBe("C");
  });

  it("su puesto final llega con el aviso del podio", () => {
    const model = run(event({ type: "room_finished", payload: {} }), event({ type: "final_revealed", payload: { results: { [ME]: { points: 2000, position: 1 }, other: { points: 100, position: 2 } } } }));
    expect(model.final).toEqual({ points: 2000, position: 1 });
    expect(studentView(model)).toBe("final");
  });

  it("si cierran la sala, un aviso posterior no la reabre", () => {
    const model = run(event({ type: "room_closed", payload: {} }), event({ type: "room_finished", payload: {} }), event({ type: "final_revealed", payload: { results: {} } }));
    expect(model.status).toBe("closed");
  });

  it("una respuesta fallida permite volver a elegir", () => expect(run(event(opened(1)), { type: "answered", option: "A" }, { type: "answer_failed" }).myAnswer).toBeNull());
});

describe("estado del servidor", () => {
  it("carga todo lo que dice el servidor, incluida su respuesta ya enviada", () => {
    const model = run(server({ status: "question", current_position: 2, timer_seconds: 30, question_started_at: "2026-12-02T10:00:00Z" }, { question: question(2), my_answer: "B" }));
    expect(model).toMatchObject({ loaded: true, position: 2, timerSeconds: 30, myAnswer: "B", clockReceivedAt: 5 });
  });

  it("una respuesta vieja del servidor no hace retroceder la pantalla", () => {
    const model = run(event(opened(2)), server({ status: "question", current_position: 1 }, { question: question(1) }));
    expect(model.position).toBe(2);
    expect(model.question?.statement).toBe("Pregunta 2");
  });

  it("tampoco hace retroceder de los resultados a la pregunta", () => {
    const model = run(event(opened(1)), event(closed(1)), server({ status: "question", current_position: 1 }, { question: question(1) }));
    expect(model.status).toBe("results");
  });

  it("una respuesta más nueva del servidor sí avanza", () => {
    const model = run(event(opened(1)), server({ status: "results", current_position: 1 }, { question: question(1), result: { is_correct: true, points_earned: 500, total_points: 500, position: 1, time_expired: false } }));
    expect(model.status).toBe("results");
    expect(model.result?.points_earned).toBe(500);
  });
});

describe("anfitrión desconectado", () => {
  const away: RoomEvent = { type: "presence_leave", key: "host-1", role: "host" };
  const back: RoomEvent = { type: "presence_join", key: "host-1", role: "host" };
  it("se marca al irse el anfitrión y se quita cuando vuelve", () => {
    expect(showHostAway(run(event(opened(1)), event(away)))).toBe(true);
    expect(showHostAway(run(event(opened(1)), event(away), event(back)))).toBe(false);
  });
  it("la presencia de otros estudiantes no cuenta", () => expect(run(event(opened(1)), event({ type: "presence_leave", key: "x", role: "player" })).hostAway).toBe(false));
  it("no se avisa si la sala ya se cerró o ya se mostró el podio", () => {
    expect(showHostAway(run(event(opened(1)), event(away), event({ type: "room_closed", payload: {} })))).toBe(false);
    expect(showHostAway(run(event(away), event({ type: "final_revealed", payload: { results: { [ME]: { points: 1, position: 1 } } } })))).toBe(false);
  });
});

describe("aviso al salir", () => {
  it("activo mientras la sala sigue en marcha", () => expect(leaveGuardActive(run(server({ status: "lobby" })))).toBe(true));
  it("sin estado cargado no avisa", () => expect(leaveGuardActive(initialStudentRoom)).toBe(false));
  it("ya con su puesto final o con la sala cerrada, no", () => {
    expect(leaveGuardActive(run(server({ status: "finished" }, { final: { points: 1, position: 1 } })))).toBe(false);
    expect(leaveGuardActive(run(event({ type: "room_closed", payload: {} })))).toBe(false);
  });
  it("esperando el podio sí avisa", () => expect(leaveGuardActive(run(server({ status: "finished" })))).toBe(true));
});
