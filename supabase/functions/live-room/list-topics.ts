import { requireProfile } from "../_shared/auth.ts";
import { TABLES } from "../_shared/database.constants.ts";
import { AppError, json } from "../_shared/errors.ts";
import type { EdgeContext } from "../_shared/types.ts";

/**
 * GET /live-room/topics
 * Temas del grupo del anfitrión (cursos activos de su profesor) que ya tienen
 * preguntas activas, para elegir el de la sala.
 */
export async function listTopics(
  _request: Request,
  context: EdgeContext,
): Promise<Response> {
  const host = await requireProfile(context, ["host"]);
  const { data: group, error: groupError } = await context.supabaseAdmin
    .from(TABLES.liveHosts)
    .select("teacher_id")
    .eq("host_id", host.id)
    .maybeSingle();
  if (groupError) {
    throw new AppError(500, "live_group_failed", groupError.message);
  }
  if (!group?.teacher_id) return json({ topics: [] });

  const { data: courses, error: coursesError } = await context.supabaseAdmin
    .from(TABLES.courses)
    .select("id,name,topics(id,name,position,status)")
    .eq("teacher_id", group.teacher_id)
    .eq("college_id", host.college_id!)
    .eq("status", "active")
    .order("name");
  if (coursesError) {
    throw new AppError(500, "live_topics_failed", coursesError.message);
  }

  const topics = courses.flatMap((course) =>
    course.topics
      .filter((topic) => topic.status === "active")
      .sort((a, b) => a.position - b.position)
      .map((topic) => ({
        course_id: course.id,
        course_name: course.name,
        topic_id: topic.id,
        topic_name: topic.name,
      }))
  );
  if (topics.length === 0) return json({ topics: [] });

  const { data: questions, error: questionsError } = await context.supabaseAdmin
    .from(TABLES.questions)
    .select("topic_id")
    .in("topic_id", topics.map((topic) => topic.topic_id))
    .eq("status", "active");
  if (questionsError) {
    throw new AppError(500, "live_topics_failed", questionsError.message);
  }
  const questionCounts = new Map<string, number>();
  for (const { topic_id } of questions) {
    questionCounts.set(topic_id, (questionCounts.get(topic_id) ?? 0) + 1);
  }

  return json({
    topics: topics
      .map((topic) => ({
        ...topic,
        question_count: questionCounts.get(topic.topic_id) ?? 0,
      }))
      .filter((topic) => topic.question_count > 0),
  });
}
