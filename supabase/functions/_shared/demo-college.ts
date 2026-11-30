import { TABLES } from "./database.constants.ts";
import { AppError } from "./errors.ts";
import { DEMO_COLLEGE_CODE } from "./free-mode.ts";
import type { EdgeContext } from "./types.ts";

/** Id de la institución demo; su código está reservado y la base impide borrarla. */
export async function demoCollegeId(context: EdgeContext): Promise<string> {
  const { data, error } = await context.supabaseAdmin
    .from(TABLES.colleges)
    .select("id")
    .ilike("code", DEMO_COLLEGE_CODE)
    .limit(1)
    .maybeSingle();
  if (error) throw new AppError(500, "free_mode_lookup_failed", error.message);
  if (!data) {
    throw new AppError(
      503,
      "free_mode_unavailable",
      "The free mode is not available right now.",
    );
  }
  return data.id;
}

/** Tema activo de un curso activo de la institución demo, o 404 `topic_not_found`. */
export async function requireDemoTopic(
  context: EdgeContext,
  topicId: string,
): Promise<{ id: string; name: string }> {
  const collegeId = await demoCollegeId(context);
  const { supabaseAdmin } = context;
  const { data: topic, error } = await supabaseAdmin
    .from(TABLES.topics)
    .select("id,name,course_id")
    .eq("id", topicId)
    .eq("status", "active")
    .maybeSingle();
  if (error) throw new AppError(500, "free_mode_lookup_failed", error.message);
  const { data: course } = topic
    ? await supabaseAdmin
      .from(TABLES.courses)
      .select("id")
      .eq("id", topic.course_id)
      .eq("college_id", collegeId)
      .eq("status", "active")
      .maybeSingle()
    : { data: null };
  if (!topic || !course) {
    throw new AppError(404, "topic_not_found", "Topic not found.");
  }
  return { id: topic.id, name: topic.name };
}
