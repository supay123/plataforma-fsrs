import { describe, expect, it } from "vitest";
import type { AnswerCounts } from "./api";
import { allAnswered, finishButtonLabel, introMessage, isLastQuestion, optionShare, pickAnswerCounts, placesClimbed, questionEndsAt, questionStartsAt, secondsLeft } from "./quiz-model";

const counts = (position: number, answered: number, total = 10): AnswerCounts => ({ position, answered, total_players: total, counts: { A: answered, B: 0, C: 0, D: 0 } });

describe("questionEndsAt", () => {
  const room = { timer_seconds: 30, question_started_at: "2026-12-02T10:00:00.000Z" };
  it("sin timer no hay fin", () => expect(questionEndsAt({ ...room, timer_seconds: null }, "2026-12-02T10:00:05.000Z", 0)).toBeNull());
  it("con el reloj sincronizado termina a los 30 s de empezar", () => {
    const serverNow = "2026-12-02T10:00:05.000Z";
    expect(questionEndsAt(room, serverNow, Date.parse(serverNow))).toBe(Date.parse("2026-12-02T10:00:30.000Z"));
  });
  it("corrige un reloj local atrasado respecto al servidor", () => {
    // El servidor dice que son las 10:00:05 pero este equipo cree que son las 09:59:05 (1 minuto atrasado).
    const receivedAt = Date.parse("2026-12-02T09:59:05.000Z");
    const endsAt = questionEndsAt(room, "2026-12-02T10:00:05.000Z", receivedAt)!;
    expect(endsAt).toBe(Date.parse("2026-12-02T09:59:30.000Z"));
    expect(secondsLeft(endsAt, receivedAt)).toBe(25);
  });
});

describe("secondsLeft", () => {
  it("redondea hacia arriba y no baja de 0", () => {
    expect(secondsLeft(10_500, 10_000)).toBe(1);
    expect(secondsLeft(10_000, 12_000)).toBe(0);
  });
});

describe("botón de finalizar", () => {
  it("en la última pregunta dice Finalizar prueba", () => {
    expect(isLastQuestion({ current_position: 10, question_count: 10 })).toBe(true);
    expect(finishButtonLabel({ current_position: 10, question_count: 10 })).toBe("Finalizar prueba");
  });
  it("en las demás dice Finalizar pregunta", () => expect(finishButtonLabel({ current_position: 3, question_count: 10 })).toBe("Finalizar pregunta"));
});

describe("pickAnswerCounts", () => {
  it("prefiere el aviso en vivo si no va por detrás del servidor", () => expect(pickAnswerCounts(counts(1, 3), counts(1, 5), 1)?.answered).toBe(5));
  it("usa el servidor si el aviso en vivo va por detrás", () => expect(pickAnswerCounts(counts(1, 8), counts(1, 5), 1)?.answered).toBe(8));
  it("ignora los conteos de otra pregunta", () => {
    expect(pickAnswerCounts(counts(1, 9), counts(1, 9), 2)).toBeNull();
    expect(pickAnswerCounts(counts(2, 0), counts(1, 9), 2)?.answered).toBe(0);
  });
  it("sin nada devuelve null", () => expect(pickAnswerCounts(null, null, 1)).toBeNull());
});

describe("los segundos iniciales de cada pregunta", () => {
  it("el inicio se corrige con el reloj del servidor", () => {
    expect(questionStartsAt("2026-12-04T10:00:05.000Z", "2026-12-04T10:00:00.000Z", 1000)).toBe(6000);
    expect(questionStartsAt(null, "2026-12-04T10:00:00.000Z", 1000)).toBeNull();
  });
  it("el mensaje cambia cada cuarto de la cuenta previa", () => {
    const startsAt = 100_000;
    expect(introMessage(startsAt, startsAt - 5000)).toBe("Preparado");
    expect(introMessage(startsAt, startsAt - 3500)).toBe("En sus marchas");
    expect(introMessage(startsAt, startsAt - 2000)).toBe("Listo");
    expect(introMessage(startsAt, startsAt - 500)).toBe("Vamos");
    expect(introMessage(startsAt, startsAt + 500)).toBe("Vamos");
  });
  it("cuenta los puestos que subió alguien", () => {
    expect(placesClimbed({ position: 2, previous_position: 5 })).toBe(3);
    expect(placesClimbed({ position: 4, previous_position: 2 })).toBe(0);
  });
});

describe("allAnswered y optionShare", () => {
  it("todos respondieron solo cuando hay estudiantes y respondieron todos", () => {
    expect(allAnswered(counts(1, 10, 10))).toBe(true);
    expect(allAnswered(counts(1, 9, 10))).toBe(false);
    expect(allAnswered(counts(1, 0, 0))).toBe(false);
    expect(allAnswered(null)).toBe(false);
  });
  it("el porcentaje se calcula sobre todos los estudiantes", () => {
    // La más elegida llena la barra y las demás son proporcionales a ella.
    const shared = { ...counts(1, 10, 10), counts: { A: 10, B: 5, C: 0, D: 1 } };
    expect(optionShare(10, shared)).toBe(100);
    expect(optionShare(5, shared)).toBe(50);
    expect(optionShare(0, shared)).toBe(0);
    expect(optionShare(0, { ...shared, counts: { A: 0, B: 0, C: 0, D: 0 } })).toBe(0);
    expect(optionShare(3, null)).toBe(0);
  });
});
