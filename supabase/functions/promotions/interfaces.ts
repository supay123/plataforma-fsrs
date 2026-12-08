export interface PromotionBody {
  name?: unknown;
  college_id?: unknown;
  topic_id?: unknown;
  question_count?: unknown;
  minimum_score?: unknown;
  price_soles?: unknown;
  max_attempts?: unknown;
  claim_code?: unknown;
}

export interface StartAttemptBody {
  promotion_id?: unknown;
  /** Token anónimo del dispositivo, guardado en el navegador. */
  device_token?: unknown;
}

export interface FinishAttemptBody extends StartAttemptBody {
  /** Opción elegida por id de pregunta. */
  answers?: unknown;
}

/** Lo que ve quien abre el link; el precio y el código solo salen al ganar. */
export interface PromotionStatus {
  state: "ready" | "retry" | "won" | "exhausted";
  question_count: number;
  minimum_score: number;
  attempts_left: number;
  correct_count: number | null;
  price_soles: number | null;
  claim_code: string | null;
}
