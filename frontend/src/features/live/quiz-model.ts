import type { AnswerCounts, RoomSummary } from "./api";

/**
 * Cuándo termina el timer de la pregunta, en la hora de este navegador. El reloj de este equipo
 * puede estar adelantado o atrasado, así que se corrige con la hora del servidor de la última
 * respuesta (`serverNow`) y el momento en que llegó (`receivedAt`).
 */
export function questionEndsAt(room: Pick<RoomSummary, "timer_seconds" | "question_started_at">, serverNow: string, receivedAt: number): number | null {
  if (!room.timer_seconds || !room.question_started_at) return null;
  const clockOffset = Date.parse(serverNow) - receivedAt;
  return Date.parse(room.question_started_at) + room.timer_seconds * 1000 - clockOffset;
}

export const secondsLeft = (endsAt: number, now: number) => Math.max(0, Math.ceil((endsAt - now) / 1000));

export const isLastQuestion = (room: Pick<RoomSummary, "current_position" | "question_count">) => room.current_position >= room.question_count;

/** Sin timer, el anfitrión cierra la pregunta; en la última, el botón dice "Finalizar prueba". */
export const finishButtonLabel = (room: Pick<RoomSummary, "current_position" | "question_count">) => (isLastQuestion(room) ? "Finalizar prueba" : "Finalizar pregunta");

/**
 * Conteo a mostrar: el último aviso en vivo si es de la pregunta actual y no va por detrás de lo que
 * dice el servidor (los avisos y el estado pueden llegar en distinto orden); si no, el del servidor.
 */
export function pickAnswerCounts(fromServer: AnswerCounts | null, live: AnswerCounts | null, position: number): AnswerCounts | null {
  const usableLive = live && live.position === position ? live : null;
  const usableServer = fromServer && fromServer.position === position ? fromServer : null;
  if (usableLive && usableServer) return usableLive.answered >= usableServer.answered ? usableLive : usableServer;
  return usableLive ?? usableServer;
}

export const allAnswered = (counts: AnswerCounts | null) => counts !== null && counts.total_players > 0 && counts.answered >= counts.total_players;

/** Porcentaje (0–100) de quienes respondieron cada alternativa, sobre el total de estudiantes. */
export const optionShare = (count: number, totalPlayers: number) => (totalPlayers > 0 ? Math.min(100, Math.round((count / totalPlayers) * 100)) : 0);
