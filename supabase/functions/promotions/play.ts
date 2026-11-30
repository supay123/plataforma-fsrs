import { TABLES } from "../_shared/database.constants.ts";
import { AppError, json, readJson } from "../_shared/errors.ts";
import { pickRandom } from "../_shared/free-mode.ts";
import { gradeAnswers } from "../_shared/promotions.ts";
import type { EdgeContext } from "../_shared/types.ts";
import { uuid } from "../_shared/validation.ts";
import type { FinishAttemptBody, StartAttemptBody } from "./interfaces.ts";
import { buildStatus, deviceCorrectCounts, findPromotion } from "./status.ts";

const POSTGRES_UNIQUE_VIOLATION = "23505";

/** GET /promotions/status?promotion_id=&device_token= — pantalla que le corresponde al dispositivo. */
export async function getStatus(
  request: Request,
  context: EdgeContext,
): Promise<Response> {
  const parameters = new URL(request.url).searchParams;
  const promotion = await findPromotion(
    context,
    uuid(parameters.get("promotion_id"), "promotion_id"),
  );
  const correctCounts = await deviceCorrectCounts(
    context,
    promotion.id,
    uuid(parameters.get("device_token"), "device_token"),
  );
  return json(buildStatus(promotion, correctCounts));
}

async function activeQuestions(context: EdgeContext, topicId: string) {
  const { data, error } = await context.supabaseAdmin
    .from(TABLES.questions)
    .select(
      "id,statement,option_a,option_b,option_c,option_d,correct_option,explanation",
    )
    .eq("topic_id", topicId)
    .eq("status", "active");
  if (error) throw new AppError(500, "promotion_lookup_failed", error.message);
  return data ?? [];
}

/**
 * POST /promotions/attempts — empieza un intento: `question_count` preguntas
 * al azar del tema, con su respuesta como en el modo gratuito. No guarda nada:
 * el intento cuenta al enviar la última pregunta (POST /promotions/attempts/finish).
 */
export async function startAttempt(
  request: Request,
  context: EdgeContext,
): Promise<Response> {
  const body = await readJson<StartAttemptBody>(request);
  const promotion = await findPromotion(
    context,
    uuid(body.promotion_id, "promotion_id"),
  );
  const status = buildStatus(
    promotion,
    await deviceCorrectCounts(
      context,
      promotion.id,
      uuid(body.device_token, "device_token"),
    ),
  );
  if (status.state === "won" || status.state === "exhausted") {
    throw new AppError(
      409,
      "promotion_not_playable",
      "This device cannot take the promotion again.",
    );
  }

  const questions = await activeQuestions(context, promotion.topic_id);
  if (questions.length < promotion.question_count) {
    throw new AppError(
      409,
      "insufficient_active_questions",
      `This topic needs ${promotion.question_count} active questions.`,
    );
  }
  return json({
    questions: pickRandom(questions, promotion.question_count),
  });
}

/** POST /promotions/attempts/finish — califica en el servidor, guarda el intento y devuelve la pantalla final. */
export async function finishAttempt(
  request: Request,
  context: EdgeContext,
): Promise<Response> {
  const body = await readJson<FinishAttemptBody>(request);
  const promotion = await findPromotion(
    context,
    uuid(body.promotion_id, "promotion_id"),
  );
  const deviceToken = uuid(body.device_token, "device_token");
  const previousCounts = await deviceCorrectCounts(
    context,
    promotion.id,
    deviceToken,
  );
  if (
    buildStatus(promotion, previousCounts).state === "won" ||
    previousCounts.length >= promotion.max_attempts
  ) {
    throw new AppError(
      409,
      "promotion_not_playable",
      "This device cannot take the promotion again.",
    );
  }

  const correctOptionByQuestionId = new Map(
    (await activeQuestions(context, promotion.topic_id)).map((
      question,
    ) => [question.id, question.correct_option]),
  );
  const correctCount = gradeAnswers(
    correctOptionByQuestionId,
    body.answers,
    promotion.question_count,
  );

  const { error } = await context.supabaseAdmin
    .from(TABLES.promotionAttempts)
    .insert({
      promotion_id: promotion.id,
      device_token: deviceToken,
      attempt_number: previousCounts.length + 1,
      correct_count: correctCount,
    });
  if (error) {
    if (error.code === POSTGRES_UNIQUE_VIOLATION) {
      throw new AppError(
        409,
        "promotion_not_playable",
        "This attempt was already submitted.",
      );
    }
    throw new AppError(500, "promotion_attempt_failed", error.message);
  }
  return json(buildStatus(promotion, [...previousCounts, correctCount]));
}
