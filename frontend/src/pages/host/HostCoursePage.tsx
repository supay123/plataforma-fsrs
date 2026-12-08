import { useQuery } from "@tanstack/react-query";
import { ChevronLeft } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Alert, PageHeader } from "../../components/ui";
import { listStudentCourses, listTopics } from "../../features/courses/api";
import { BlockedBadge, CourseTopicsSkeleton, TOPIC_ACTION_CLASS, TopicCard, TopicGrid } from "../../features/courses/TopicCards";
import { getQuestionCounts, type LiveTopic } from "../../features/live/api";
import { RoomSetupModal } from "../../features/live/RoomSetupModal";
import { MascotAdvice } from "../../features/mascot/MascotAdvice";
import { topicAccess } from "../../features/progress/api";

/** Temas de un curso del anfitrión, como los ve un estudiante; elegir uno abre la configuración de la sala. */
export function HostCoursePage() {
  const { courseId = "" } = useParams();
  const courses = useQuery({ queryKey: ["student-courses"], queryFn: listStudentCourses });
  const topics = useQuery({ queryKey: ["topics", courseId], queryFn: () => listTopics(courseId) });
  const access = useQuery({ queryKey: ["topic-access", courseId], queryFn: () => topicAccess(courseId) });
  const counts = useQuery({ queryKey: ["live-question-counts", courseId], queryFn: () => getQuestionCounts(courseId) });
  const [pickedTopic, setPickedTopic] = useState<LiveTopic | null>(null);

  if (topics.isLoading || access.isLoading || counts.isLoading) return <CourseTopicsSkeleton />;
  const failure = topics.error ?? access.error ?? counts.error;
  const active = topics.data?.filter((topic) => topic.status === "active") ?? [];

  return <div className="grid grid-cols-1 gap-6">
    <Link to="/anfitrion" className="inline-flex w-fit items-center gap-1 text-sm font-semibold text-fg-muted transition hover:text-fg"><ChevronLeft size={16} />Mis cursos</Link>
    <PageHeader className="mb-0! portal:mb-0!" title={courses.data?.find((course) => course.id === courseId)?.name ?? "Curso"} description="Temas disponibles para abrir una sala." />
    <MascotAdvice event={active.length ? "rest" : "sleep"}>
      {active.length ? "Elige un tema para abrir la sala." : "Este curso aún no tiene temas disponibles."}
    </MascotAdvice>
    {failure ? <Alert tone="error">{failure.message}</Alert> : <TopicGrid>{active.map((topic, index) => {
      const blocked = access.data?.find((row) => row.topic_id === topic.id)?.is_blocked ?? false;
      const questionCount = counts.data?.[topic.id] ?? 0;
      const available = !blocked && questionCount > 0;
      return <TopicCard key={topic.id} index={index} className={available ? "hover:border-primary" : "opacity-55"} badge={blocked && <BlockedBadge />}
        title={available
          ? <button type="button" className={`text-left ${TOPIC_ACTION_CLASS}`} onClick={() => setPickedTopic({ topic_id: topic.id, topic_name: topic.name, question_count: questionCount })}>{topic.name}</button>
          : topic.name}>
        <p className="text-sm text-fg-muted">{questionCount === 0 ? "Sin preguntas" : `${questionCount} ${questionCount === 1 ? "pregunta" : "preguntas"}`}</p>
      </TopicCard>;
    })}</TopicGrid>}
    {pickedTopic && <RoomSetupModal topic={pickedTopic} onCancel={() => setPickedTopic(null)} />}
  </div>;
}
