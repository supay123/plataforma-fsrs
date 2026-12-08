import { describe, expect, it } from "vitest";
import { defaultQuestionCount, roomSetupBody, roomSetupErrors } from "./room-setup";

const draft = { questionCount: "10", timerEnabled: false, timerSeconds: "120", allowGuests: true };

describe("roomSetupErrors", () => {
  it("acepta la configuración por defecto", () => expect(roomSetupErrors(draft, 40)).toEqual({}));
  it("rechaza 0 preguntas y más de las que tiene el tema", () => {
    expect(roomSetupErrors({ ...draft, questionCount: "0" }, 40).questionCount).toBe("Elige entre 1 y 40.");
    expect(roomSetupErrors({ ...draft, questionCount: "41" }, 40).questionCount).toBe("Elige entre 1 y 40.");
    expect(roomSetupErrors({ ...draft, questionCount: "" }, 40).questionCount).toBe("Elige entre 1 y 40.");
  });
  it("no valida el tiempo mientras el límite está desactivado", () => expect(roomSetupErrors({ ...draft, timerSeconds: "1" }, 40)).toEqual({}));
  it("valida el rango del tiempo cuando está activado", () => {
    expect(roomSetupErrors({ ...draft, timerEnabled: true, timerSeconds: "4" }, 40).timerSeconds).toBe("Elige entre 5 y 3600 segundos.");
    expect(roomSetupErrors({ ...draft, timerEnabled: true, timerSeconds: "3601" }, 40).timerSeconds).toBe("Elige entre 5 y 3600 segundos.");
    expect(roomSetupErrors({ ...draft, timerEnabled: true, timerSeconds: "30" }, 40)).toEqual({});
  });
});

describe("defaultQuestionCount", () => {
  it("son 10 o las que haya", () => {
    expect(defaultQuestionCount(40)).toBe(10);
    expect(defaultQuestionCount(6)).toBe(6);
  });
});

describe("roomSetupBody", () => {
  it("sin límite de tiempo no envía el tiempo", () => expect(roomSetupBody("t1", draft)).toEqual({ topic_id: "t1", question_count: 10, allow_guests: true }));
  it("con límite de tiempo lo envía", () => expect(roomSetupBody("t1", { ...draft, timerEnabled: true, timerSeconds: "90" })).toEqual({ topic_id: "t1", question_count: 10, allow_guests: true, timer_seconds: 90 }));
});
