import { requireProfile, writeAudit } from "../_shared/auth.ts";
import { RPCS, TABLES } from "../_shared/database.constants.ts";
import { requireCollegeTopic } from "../_shared/college-topic.ts";
import { AppError, json, readJson } from "../_shared/errors.ts";
import { buildCatalog } from "../_shared/free-mode.ts";
import { loadCatalogSource } from "../_shared/free-mode-catalog.ts";
import { parsePromotionInput } from "../_shared/promotions.ts";
import type { EdgeContext } from "../_shared/types.ts";
import { uuid } from "../_shared/validation.ts";
import type { PromotionBody } from "./interfaces.ts";
import { findPromotion } from "./status.ts";

const ADMIN_ONLY = ["admin"] as const;

/** GET /promotions/catalog?college_id= — grupos → cursos → temas de la institución, con sus preguntas activas. */
export async function getCatalog(
  request: Request,
  context: EdgeContext,
): Promise<Response> {
  await requireProfile(context, [...ADMIN_ONLY]);
  const source = await loadCatalogSource(
    context,
    uuid(new URL(request.url).searchParams.get("college_id"), "college_id"),
  );
  const groups = buildCatalog(source, 1).map((group) => ({
    ...group,
    courses: group.courses.map((course) => ({
      ...course,
      topics: course.topics.map((topic) => ({
        ...topic,
        question_count: source.questionCounts.get(topic.id) ?? 0,
      })),
    })),
  }));
  return json({ groups });
}

/** GET /promotions — todas las promociones con su tema y cuántas personas la intentaron. */
export async function listPromotions(
  _request: Request,
  context: EdgeContext,
): Promise<Response> {
  await requireProfile(context, [...ADMIN_ONLY]);
  const { supabaseAdmin } = context;
  const lookupFailed = (message: string) =>
    new AppError(500, "promotion_lookup_failed", message);

  const { data: promotions, error } = await supabaseAdmin
    .from(TABLES.promotions)
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw lookupFailed(error.message);

  const topicIds = [
    ...new Set((promotions ?? []).map((item) => item.topic_id)),
  ];
  const { data: topics, error: topicsError } = topicIds.length === 0
    ? { data: [], error: null }
    : await supabaseAdmin.from(TABLES.topics).select("id,name,course_id").in(
      "id",
      topicIds,
    );
  if (topicsError) throw lookupFailed(topicsError.message);

  const courseIds = [
    ...new Set((topics ?? []).map((topic) => topic.course_id)),
  ];
  const { data: courses, error: coursesError } = courseIds.length === 0
    ? { data: [], error: null }
    : await supabaseAdmin.from(TABLES.courses).select(
      "id,name,teacher_id,college_id",
    ).in(
      "id",
      courseIds,
    );
  if (coursesError) throw lookupFailed(coursesError.message);

  const teacherIds = [
    ...new Set((courses ?? []).map((course) => course.teacher_id)),
  ];
  const { data: teachers, error: teachersError } = teacherIds.length === 0
    ? { data: [], error: null }
    : await supabaseAdmin.from(TABLES.profiles).select("id,full_name").in(
      "id",
      teacherIds,
    );
  if (teachersError) throw lookupFailed(teachersError.message);

  const collegeIds = [
    ...new Set((courses ?? []).map((course) => course.college_id)),
  ];
  const { data: colleges, error: collegesError } = collegeIds.length === 0
    ? { data: [], error: null }
    : await supabaseAdmin.from(TABLES.colleges).select("id,name").in(
      "id",
      collegeIds,
    );
  if (collegesError) throw lookupFailed(collegesError.message);

  const { data: participants, error: participantsError } = await supabaseAdmin
    .rpc(RPCS.promotionParticipants);
  if (participantsError) throw lookupFailed(participantsError.message);

  return json({
    promotions: (promotions ?? []).map((promotion) => {
      const topic = topics?.find((item) => item.id === promotion.topic_id);
      const course = courses?.find((item) => item.id === topic?.course_id);
      const teacher = teachers?.find((item) => item.id === course?.teacher_id);
      return {
        ...promotion,
        price_soles: Number(promotion.price_soles),
        college_id: course?.college_id ?? null,
        college_name: colleges?.find((item) =>
          item.id === course?.college_id
        )?.name ??
          null,
        teacher_id: teacher?.id ?? null,
        teacher_name: teacher?.full_name ?? null,
        course_id: course?.id ?? null,
        course_name: course?.name ?? null,
        topic_name: topic?.name ?? null,
        participants: Number(
          participants?.find((item) => item.promotion_id === promotion.id)
            ?.participants ?? 0,
        ),
      };
    }),
  });
}

async function validatedPromotion(
  context: EdgeContext,
  body: PromotionBody,
) {
  const topic = await requireCollegeTopic(
    context,
    uuid(body.topic_id, "topic_id"),
    uuid(body.college_id, "college_id"),
  );
  const input = parsePromotionInput(body as Record<string, unknown>);
  const { count, error } = await context.supabaseAdmin
    .from(TABLES.questions)
    .select("id", { count: "exact", head: true })
    .eq("topic_id", topic.id)
    .eq("status", "active");
  if (error) throw new AppError(500, "promotion_lookup_failed", error.message);
  if ((count ?? 0) < input.question_count) {
    throw new AppError(
      409,
      "insufficient_active_questions",
      `This topic has only ${count ?? 0} active questions.`,
    );
  }
  return { topicId: topic.id, ...input };
}

/** POST /promotions — crea el link. */
export async function createPromotion(
  request: Request,
  context: EdgeContext,
): Promise<Response> {
  const admin = await requireProfile(context, [...ADMIN_ONLY]);
  const { topicId, ...input } = await validatedPromotion(
    context,
    await readJson<PromotionBody>(request),
  );
  const { data, error } = await context.supabaseAdmin
    .from(TABLES.promotions)
    .insert({ ...input, topic_id: topicId, created_by: admin.id })
    .select("*")
    .single();
  if (error) throw new AppError(400, "promotion_create_failed", error.message);
  await writeAudit(context, admin, "promotion.create", "promotion", data.id);
  return json({ promotion: data }, 201);
}

/** PUT /promotions?id= — edita el link (institución y tema, preguntas, nota mínima, precio, intentos y código). */
export async function updatePromotion(
  request: Request,
  context: EdgeContext,
): Promise<Response> {
  const admin = await requireProfile(context, [...ADMIN_ONLY]);
  const promotion = await findPromotion(
    context,
    uuid(new URL(request.url).searchParams.get("id"), "id"),
  );
  const { topicId, ...input } = await validatedPromotion(
    context,
    await readJson<PromotionBody>(request),
  );
  const { data, error } = await context.supabaseAdmin
    .from(TABLES.promotions)
    .update({
      ...input,
      topic_id: topicId,
      updated_at: new Date().toISOString(),
    })
    .eq("id", promotion.id)
    .select("*")
    .single();
  if (error) throw new AppError(400, "promotion_update_failed", error.message);
  await writeAudit(
    context,
    admin,
    "promotion.update",
    "promotion",
    promotion.id,
  );
  return json({ promotion: data });
}

/** DELETE /promotions?id= — elimina el link con todos sus intentos (cascada). */
export async function deletePromotion(
  request: Request,
  context: EdgeContext,
): Promise<Response> {
  const admin = await requireProfile(context, [...ADMIN_ONLY]);
  const promotion = await findPromotion(
    context,
    uuid(new URL(request.url).searchParams.get("id"), "id"),
  );
  const { error } = await context.supabaseAdmin
    .from(TABLES.promotions)
    .delete()
    .eq("id", promotion.id);
  if (error) throw new AppError(400, "promotion_delete_failed", error.message);
  await writeAudit(
    context,
    admin,
    "promotion.delete",
    "promotion",
    promotion.id,
  );
  return json({ ok: true });
}
