import { TABLES } from "./database.constants.ts";
import { AppError } from "./errors.ts";
import type { EdgeContext } from "./types.ts";

/** Tema activo de un curso activo de la institución, o 404 `topic_not_found`. */
export async function requireCollegeTopic(
  context: EdgeContext,
  topicId: string,
  collegeId: string,
): Promise<{ id: string; name: string }> {
  const { data: topic, error } = await context.supabaseAdmin
    .from(TABLES.topics)
    .select("id,name,course:courses!inner(college_id,status)")
    .eq("id", topicId)
    .eq("status", "active")
    .eq("course.college_id", collegeId)
    .eq("course.status", "active")
    .maybeSingle();
  if (error) throw new AppError(500, "topic_lookup_failed", error.message);
  if (!topic) throw new AppError(404, "topic_not_found", "Topic not found.");
  return { id: topic.id, name: topic.name };
}
