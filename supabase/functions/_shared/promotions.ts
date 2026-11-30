import { AppError } from "./errors.ts";
import { requiredString } from "./validation.ts";

export const PROMOTION_MAX_QUESTIONS = 100;
export const PROMOTION_MAX_ATTEMPTS = 20;
const PROMOTION_MAX_PRICE_SOLES = 99999.99;

export type PromotionState = "ready" | "retry" | "won" | "exhausted";

export interface PromotionRules {
  minimumScore: number | null;
  maxAttempts: number;
}

export interface PromotionInput {
  question_count: number;
  minimum_score: number | null;
  price_soles: number;
  max_attempts: number;
  claim_code: string | null;
}

function integerInRange(
  value: unknown,
  field: string,
  minimum: number,
  maximum: number,
): number {
  if (
    !Number.isInteger(value) || (value as number) < minimum ||
    (value as number) > maximum
  ) {
    throw new AppError(
      400,
      "validation_error",
      `${field} must be an integer between ${minimum} and ${maximum}.`,
    );
  }
  return value as number;
}

/** Valida y normaliza la parte numérica y el código del cuerpo de crear/editar. */
export function parsePromotionInput(
  body: Record<string, unknown>,
): PromotionInput {
  const questionCount = integerInRange(
    body.question_count,
    "question_count",
    1,
    PROMOTION_MAX_QUESTIONS,
  );
  const minimumScore = body.minimum_score === null ||
      body.minimum_score === undefined
    ? null
    : integerInRange(body.minimum_score, "minimum_score", 0, questionCount);
  if (
    typeof body.price_soles !== "number" ||
    !Number.isFinite(body.price_soles) ||
    body.price_soles < 0 || body.price_soles > PROMOTION_MAX_PRICE_SOLES
  ) {
    throw new AppError(
      400,
      "validation_error",
      "price_soles must be a non-negative number.",
    );
  }
  const claimCode = body.claim_code === null || body.claim_code === undefined ||
      (typeof body.claim_code === "string" && body.claim_code.trim() === "")
    ? null
    : requiredString(body.claim_code, "claim_code", 40);
  return {
    question_count: questionCount,
    minimum_score: minimumScore,
    price_soles: Math.round(body.price_soles * 100) / 100,
    max_attempts: body.max_attempts === undefined ? 1 : integerInRange(
      body.max_attempts,
      "max_attempts",
      1,
      PROMOTION_MAX_ATTEMPTS,
    ),
    claim_code: claimCode,
  };
}

export function passesMinimum(
  minimumScore: number | null,
  correctCount: number,
): boolean {
  return minimumScore === null || correctCount >= minimumScore;
}

/**
 * Pantalla que corresponde a quien ya terminó `correctCounts.length` intentos:
 * gana si alguno alcanzó la nota mínima (sin mínimo, terminar basta); si no,
 * puede reintentar mientras queden intentos y, agotados, se le anima.
 */
export function promotionState(
  rules: PromotionRules,
  correctCounts: readonly number[],
): PromotionState {
  if (correctCounts.some((count) => passesMinimum(rules.minimumScore, count))) {
    return "won";
  }
  if (correctCounts.length === 0) return "ready";
  return correctCounts.length < rules.maxAttempts ? "retry" : "exhausted";
}

/**
 * Aciertos de un envío. Debe traer exactamente `expectedCount` respuestas, de
 * preguntas distintas del tema; lo contrario es un envío manipulado.
 */
export function gradeAnswers(
  correctOptionByQuestionId: ReadonlyMap<string, string>,
  answers: unknown,
  expectedCount: number,
): number {
  if (
    typeof answers !== "object" || answers === null || Array.isArray(answers)
  ) {
    throw new AppError(400, "validation_error", "answers must be an object.");
  }
  const entries = Object.entries(answers as Record<string, unknown>);
  if (entries.length !== expectedCount) {
    throw new AppError(
      400,
      "validation_error",
      `answers must contain exactly ${expectedCount} questions.`,
    );
  }
  let correctCount = 0;
  for (const [questionId, selected] of entries) {
    const correctOption = correctOptionByQuestionId.get(questionId);
    if (!correctOption || !["A", "B", "C", "D"].includes(String(selected))) {
      throw new AppError(400, "validation_error", "answers are not valid.");
    }
    if (selected === correctOption) correctCount++;
  }
  return correctCount;
}
