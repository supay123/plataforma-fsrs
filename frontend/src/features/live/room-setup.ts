/** Por defecto una sala tiene 10 preguntas (o las que tenga el tema) y no tiene límite de tiempo. */
export const DEFAULT_QUESTION_COUNT = 10;
/** Cuando se activa el límite de tiempo, empieza en 120 s (los mismos segundos de la curva de puntos). */
export const DEFAULT_TIMER_SECONDS = 120;
export const MIN_TIMER_SECONDS = 5;
export const MAX_TIMER_SECONDS = 3600;

export const defaultQuestionCount = (available: number) => Math.min(DEFAULT_QUESTION_COUNT, available);

export interface RoomSetupDraft { questionCount: string; timerEnabled: boolean; timerSeconds: string; allowGuests: boolean }
export interface RoomSetupErrors { questionCount?: string; timerSeconds?: string }

const asInteger = (text: string) => (/^\d+$/.test(text.trim()) ? Number(text) : Number.NaN);

export function roomSetupErrors(draft: RoomSetupDraft, available: number): RoomSetupErrors {
  const errors: RoomSetupErrors = {};
  const count = asInteger(draft.questionCount);
  if (!Number.isInteger(count) || count < 1 || count > available) errors.questionCount = `Elige entre 1 y ${available}.`;
  if (draft.timerEnabled) {
    const seconds = asInteger(draft.timerSeconds);
    if (!Number.isInteger(seconds) || seconds < MIN_TIMER_SECONDS || seconds > MAX_TIMER_SECONDS) errors.timerSeconds = `Elige entre ${MIN_TIMER_SECONDS} y ${MAX_TIMER_SECONDS} segundos.`;
  }
  return errors;
}

export function roomSetupBody(topicId: string, draft: RoomSetupDraft) {
  return {
    topic_id: topicId,
    question_count: Number(draft.questionCount),
    allow_guests: draft.allowGuests,
    ...(draft.timerEnabled ? { timer_seconds: Number(draft.timerSeconds) } : {}),
  };
}
