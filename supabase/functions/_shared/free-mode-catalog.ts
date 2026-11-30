import { TABLES } from "./database.constants.ts";
import { AppError } from "./errors.ts";
import type { CatalogSource } from "./free-mode.ts";
import { demoCollegeId } from "./demo-college.ts";
import type { EdgeContext } from "./types.ts";

/**
 * Profesores, cursos, temas y cantidad de preguntas activas de la institución
 * demo: la materia prima de los selectores del modo gratuito y de las promociones.
 */
export async function loadDemoCatalogSource(
  context: EdgeContext,
): Promise<CatalogSource> {
  const collegeId = await demoCollegeId(context);
  const { supabaseAdmin } = context;
  const lookupFailed = (message: string) =>
    new AppError(500, "free_mode_lookup_failed", message);

  const { data: teachers, error: teachersError } = await supabaseAdmin
    .from(TABLES.profiles)
    .select("id,full_name")
    .eq("college_id", collegeId)
    .eq("role", "teacher")
    .eq("is_active", true)
    .order("full_name");
  if (teachersError) throw lookupFailed(teachersError.message);

  const { data: courses, error: coursesError } = await supabaseAdmin
    .from(TABLES.courses)
    .select("id,teacher_id,name")
    .eq("college_id", collegeId)
    .eq("status", "active")
    .order("name");
  if (coursesError) throw lookupFailed(coursesError.message);

  const courseIds = (courses ?? []).map((course) => course.id);
  const questionCounts = new Map<string, number>();
  if (courseIds.length === 0) {
    return {
      teachers: teachers ?? [],
      courses: [],
      topics: [],
      questionCounts,
    };
  }

  const { data: topics, error: topicsError } = await supabaseAdmin
    .from(TABLES.topics)
    .select("id,course_id,name,position")
    .in("course_id", courseIds)
    .eq("status", "active");
  if (topicsError) throw lookupFailed(topicsError.message);

  const topicIds = (topics ?? []).map((topic) => topic.id);
  if (topicIds.length > 0) {
    const { data: questions, error: questionsError } = await supabaseAdmin
      .from(TABLES.questions)
      .select("topic_id")
      .in("topic_id", topicIds)
      .eq("status", "active");
    if (questionsError) throw lookupFailed(questionsError.message);
    for (const { topic_id } of questions ?? []) {
      questionCounts.set(topic_id, (questionCounts.get(topic_id) ?? 0) + 1);
    }
  }

  return {
    teachers: teachers ?? [],
    courses: courses ?? [],
    topics: topics ?? [],
    questionCounts,
  };
}
