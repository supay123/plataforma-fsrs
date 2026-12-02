import { useQuery } from "@tanstack/react-query";
import { Alert, Card, EmptyState } from "../../components/ui";
import { Skeleton } from "../../components/ui/skeleton";
import { listLiveTopics, type LiveTopic } from "./api";

/** Temas del grupo del anfitrión con preguntas; elige uno para abrir una sala. */
export function TopicPicker({ onSelect }: { onSelect: (topic: LiveTopic) => void }) {
  const topics = useQuery({ queryKey: ["live-topics"], queryFn: listLiveTopics });

  if (topics.isLoading) return <div role="status" aria-busy="true" aria-label="Cargando temas" className="grid gap-4 md:grid-cols-2">{[0, 1, 2, 3].map((item) => <Skeleton key={item} height={88} rounded="2xl" />)}</div>;
  if (topics.error) return <Alert tone="error">{topics.error.message}</Alert>;
  if (!topics.data?.length) return <Card><EmptyState mascot>Tu grupo todavía no tiene temas con preguntas para abrir una sala.</EmptyState></Card>;

  const byCourse = new Map<string, LiveTopic[]>();
  for (const topic of topics.data) byCourse.set(topic.course_name, [...(byCourse.get(topic.course_name) ?? []), topic]);
  return <div className="grid gap-8">
    {[...byCourse].map(([courseName, courseTopics]) => <section key={courseName} aria-label={courseName}>
      <h2 className="type-heading text-lg">{courseName}</h2>
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        {courseTopics.map((topic) => <button key={topic.topic_id} type="button" onClick={() => onSelect(topic)}
          className="min-w-0 rounded-2xl border-2 border-line bg-blocks p-4 text-left text-on-blocks shadow-[0_3px_0_var(--c-line)] transition hover:border-primary focus-visible:border-primary focus-visible:outline-none">
          <span className="block truncate font-semibold">{topic.topic_name}</span>
          <span className="mt-1 block text-sm text-fg-muted">{topic.question_count} {topic.question_count === 1 ? "pregunta" : "preguntas"}</span>
        </button>)}
      </div>
    </section>)}
  </div>;
}
