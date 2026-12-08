import { invokeFunction } from "../../lib/api/functions";
import type { FreeModeCatalogGroup, FreeModeQuestion } from "../free-mode/api";

export interface PromotionCatalogGroup extends Omit<FreeModeCatalogGroup, "courses"> {
  courses: Array<{ id: string; name: string; topics: Array<{ id: string; name: string; question_count: number }> }>;
}

export interface Promotion {
  id: string;
  name: string;
  topic_id: string;
  question_count: number;
  minimum_score: number;
  price_soles: number;
  max_attempts: number;
  claim_code: string | null;
  created_at: string;
  college_id: string | null;
  college_name: string | null;
  teacher_id: string | null;
  teacher_name: string | null;
  course_id: string | null;
  course_name: string | null;
  topic_name: string | null;
  participants: number;
}

export interface PromotionInput {
  name: string;
  college_id: string;
  topic_id: string;
  question_count: number;
  minimum_score: number;
  price_soles: number;
  max_attempts: number;
  claim_code: string | null;
}

export type PromotionState = "ready" | "retry" | "won" | "exhausted";

/** Lo que ve quien abre el link; el precio y el código solo vienen al ganar. */
export interface PromotionStatus {
  state: PromotionState;
  question_count: number;
  minimum_score: number;
  attempts_left: number;
  correct_count: number | null;
  price_soles: number | null;
  claim_code: string | null;
}

const NO_BODY = {} as Record<string, never>;

export async function getPromotionCatalog(collegeId: string) {
  const { groups } = await invokeFunction<{ groups: PromotionCatalogGroup[] }, Record<string, never>>(`promotions/catalog?college_id=${encodeURIComponent(collegeId)}`, NO_BODY, { method: "GET" });
  return groups;
}

export async function listPromotions() {
  const { promotions } = await invokeFunction<{ promotions: Promotion[] }, Record<string, never>>("promotions", NO_BODY, { method: "GET" });
  return promotions;
}

export const createPromotion = (input: PromotionInput) => invokeFunction<{ promotion: Promotion }, PromotionInput>("promotions", input);
export const updatePromotion = (id: string, input: PromotionInput) => invokeFunction<{ promotion: Promotion }, PromotionInput>(`promotions?id=${encodeURIComponent(id)}`, input, { method: "PUT" });
export const deletePromotion = (id: string) => invokeFunction<{ ok: true }, Record<string, never>>(`promotions?id=${encodeURIComponent(id)}`, NO_BODY, { method: "DELETE" });

export const getPromotionStatus = (promotionId: string, deviceToken: string) =>
  invokeFunction<PromotionStatus, Record<string, never>>(`promotions/status?promotion_id=${encodeURIComponent(promotionId)}&device_token=${encodeURIComponent(deviceToken)}`, NO_BODY, { method: "GET" });

export const startPromotionAttempt = (promotionId: string, deviceToken: string) =>
  invokeFunction<{ questions: FreeModeQuestion[] }, { promotion_id: string; device_token: string }>("promotions/attempts", { promotion_id: promotionId, device_token: deviceToken });

export const finishPromotionAttempt = (promotionId: string, deviceToken: string, answers: Record<string, string>) =>
  invokeFunction<PromotionStatus, { promotion_id: string; device_token: string; answers: Record<string, string> }>("promotions/attempts/finish", { promotion_id: promotionId, device_token: deviceToken, answers });
