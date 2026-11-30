import { TABLES } from "../_shared/database.constants.ts";
import { AppError } from "../_shared/errors.ts";
import { passesMinimum, promotionState } from "../_shared/promotions.ts";
import type { Tables } from "../_shared/database.types.ts";
import type { EdgeContext } from "../_shared/types.ts";
import type { PromotionStatus } from "./interfaces.ts";

export type PromotionRow = Tables<"promotions">;

export async function findPromotion(
  context: EdgeContext,
  promotionId: string,
): Promise<PromotionRow> {
  const { data, error } = await context.supabaseAdmin
    .from(TABLES.promotions)
    .select("*")
    .eq("id", promotionId)
    .maybeSingle();
  if (error) throw new AppError(500, "promotion_lookup_failed", error.message);
  if (!data) {
    throw new AppError(404, "promotion_not_found", "Promotion not found.");
  }
  return data;
}

export async function deviceCorrectCounts(
  context: EdgeContext,
  promotionId: string,
  deviceToken: string,
): Promise<number[]> {
  const { data, error } = await context.supabaseAdmin
    .from(TABLES.promotionAttempts)
    .select("correct_count")
    .eq("promotion_id", promotionId)
    .eq("device_token", deviceToken)
    .order("attempt_number");
  if (error) throw new AppError(500, "promotion_lookup_failed", error.message);
  return (data ?? []).map((attempt) => attempt.correct_count);
}

/** Estado del dispositivo en la promoción; el precio y el código solo se revelan al ganar. */
export function buildStatus(
  promotion: PromotionRow,
  correctCounts: number[],
): PromotionStatus {
  const state = promotionState(
    {
      minimumScore: promotion.minimum_score,
      maxAttempts: promotion.max_attempts,
    },
    correctCounts,
  );
  const won = state === "won";
  const winningCount = correctCounts.find((count) =>
    passesMinimum(promotion.minimum_score, count)
  );
  return {
    state,
    question_count: promotion.question_count,
    minimum_score: promotion.minimum_score,
    attempts_left: Math.max(promotion.max_attempts - correctCounts.length, 0),
    correct_count: won
      ? winningCount ?? null
      : correctCounts[correctCounts.length - 1] ?? null,
    price_soles: won ? Number(promotion.price_soles) : null,
    claim_code: won ? promotion.claim_code : null,
  };
}
