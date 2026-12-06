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

/** Largo (0–100) de la barra de una alternativa: la más elegida llena la barra y las demás son proporcionales a ella. */
export function optionShare(count: number, counts: AnswerCounts | null): number {
  const most = counts ? Math.max(...Object.values(counts.counts)) : 0;
  return most > 0 ? Math.round((count / most) * 100) : 0;
}

/** Segundos que la pregunta se muestra sola antes de las alternativas; debe coincidir con la migración `live_question_intro`. */
export const QUESTION_INTRO_SECONDS = 5;
export const INTRO_MESSAGES = ["Preparado", "En sus marchas", "Listo", "Vamos"] as const;

/**
 * Cuándo empieza la pregunta (terminan los segundos en que se muestra sola), en la hora de este navegador.
 * El servidor guarda ese momento como inicio de la pregunta, así que el timer y los puntos cuentan desde ahí.
 */
export function questionStartsAt(startedAt: string | null, serverNow: string, receivedAt: number): number | null {
  if (!startedAt) return null;
  return Date.parse(startedAt) - (Date.parse(serverNow) - receivedAt);
}

/** El mensaje de la cuenta previa que toca a esta altura de los segundos iniciales. */
export function introMessage(startsAt: number, now: number): string {
  const elapsed = QUESTION_INTRO_SECONDS * 1000 - (startsAt - now);
  const index = Math.floor((elapsed / (QUESTION_INTRO_SECONDS * 1000)) * INTRO_MESSAGES.length);
  return INTRO_MESSAGES[Math.min(Math.max(index, 0), INTRO_MESSAGES.length - 1)]!;
}

/** Posiciones que subió alguien en esta pregunta (0 si bajó o se quedó igual). */
export const placesClimbed = (row: { position: number; previous_position: number }) => Math.max(0, row.previous_position - row.position);
