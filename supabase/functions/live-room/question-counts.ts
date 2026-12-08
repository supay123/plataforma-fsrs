import { requireProfile } from "../_shared/auth.ts";
import { TABLES } from "../_shared/database.constants.ts";
import { AppError, json } from "../_shared/errors.ts";
import type { EdgeContext } from "../_shared/types.ts";
import { uuid } from "../_shared/validation.ts";

/**
 * GET /live-room/question-counts?course_id=
 * Preguntas activas por tema de un curso del anfitrión. Los cursos y temas los
 * lee como un estudiante, pero las preguntas no son legibles desde el navegador.
 */
export async function questionCounts(
  request: Request,
  context: EdgeContext,
): Promise<Response> {
  const host = await requireProfile(context, ["host"], true);
  const courseId = uuid(
    new URL(request.url).searchParams.get("course_id"),
    "course_id",
  );

  const { data: enrollment, error: enrollmentError } = await context
    .supabaseAdmin
    .from(TABLES.courseEnrollments)
    .select("course_id")
    .eq("course_id", courseId)
    .eq("student_id", host.id)
    .eq("status", "active")
    .maybeSingle();
  if (enrollmentError) {
    throw new AppError(500, "live_topics_failed", enrollmentError.message);
  }
  if (!enrollment) {
    throw new AppError(404, "course_not_found", "Course not found.");
  }

  const { data: topics, error } = await context.supabaseAdmin
    .from(TABLES.topics)
    .select("id,questions(count)")
    .eq("course_id", courseId)
    .eq("status", "active")
    .eq("questions.status", "active");
  if (error) throw new AppError(500, "live_topics_failed", error.message);

  return json({
    counts: Object.fromEntries(
      topics.map((topic) => [topic.id, topic.questions[0]?.count ?? 0]),
    ),
  });
}
