import { useQuery } from "@tanstack/react-query";
import { Check, ChevronLeft, ExternalLink } from "lucide-react";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { PageHeader, ProgressBar } from "../../components/ui";
import { listStudentCourses, listTopics } from "../../features/courses/api";
import { BlockedBadge, CourseTopicsSkeleton, TOPIC_ACTION_CLASS, TopicCard, TopicGrid } from "../../features/courses/TopicCards";
import { getTopicStars } from "../../features/medals/api";
import { MedalRulesHelp } from "../../features/medals/MedalRulesHelp";
import { StarSlots } from "../../features/medals/StarSlots";
import { MascotAdvice } from "../../features/mascot/MascotAdvice";
import { topicAccess, topicProgress } from "../../features/progress/api";
import { prefersReducedMotion } from "../../features/sessions/mascot-support";

// Lo que dura el saltito de la mascota antes de abrir la práctica.
const HOP_BEFORE_NAVIGATING_MS = 800;
export function StudentCoursePage() {
  const { courseId = "" } = useParams();
  const courses = useQuery({ queryKey: ["student-courses"], queryFn: listStudentCourses });
  const topics = useQuery({ queryKey: ["topics", courseId], queryFn: () => listTopics(courseId) });
  const access = useQuery({ queryKey: ["topic-access", courseId], queryFn: () => topicAccess(courseId) });
  const progress = useQuery({ queryKey: ["topic-progress"], queryFn: () => topicProgress() });
  // Las estrellas son un adorno: si fallan o el colegio no tiene medallas, los temas se ven sin ellas.
  const stars = useQuery({ queryKey: ["topic-stars"], queryFn: getTopicStars, retry: false });
  const navigate = useNavigate();
  const [pickedTopic, setPickedTopic] = useState<{ id: string; name: string } | null>(null);
  const navigationTimer = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(navigationTimer.current), []);
  if (topics.isLoading || access.isLoading) return <CourseTopicsSkeleton />;
  const active = topics.data?.filter((topic) => topic.status === "active") ?? [];
  function pickTopic(event: MouseEvent<HTMLAnchorElement>, topic: { id: string; name: string }): void {
    const opensInNewTab = event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0;
    if (opensInNewTab || prefersReducedMotion()) return;
    event.preventDefault();
    if (pickedTopic) {
      window.clearTimeout(navigationTimer.current);
      navigate(`/estudiante/temas/${pickedTopic.id}/sesion`);
      return;
    }
    setPickedTopic({ id: topic.id, name: topic.name });
    navigationTimer.current = window.setTimeout(() => navigate(`/estudiante/temas/${topic.id}/sesion`), HOP_BEFORE_NAVIGATING_MS);
  }
  return <div className="grid grid-cols-1 gap-6">
    <Link to="/estudiante" className="inline-flex w-fit items-center gap-1 text-sm font-semibold text-fg-muted transition hover:text-fg"><ChevronLeft size={16} />Mi aprendizaje</Link>
    <PageHeader className="mb-0! portal:mb-0!" title={courses.data?.find((c) => c.id === courseId)?.name ?? "Curso"} description="Temas, materiales y sesiones disponibles." />
    <MascotAdvice emphasized={Boolean(pickedTopic)} event={pickedTopic ? "streak" : active.length ? "rest" : "sleep"}>
      {pickedTopic ? `¡Vamos con «${pickedTopic.name}»!` : active.length ? "Elige un tema para practicar. Los marcados como «Nuevo» todavía no los has practicado." : "Este curso aún no tiene temas disponibles. Vuelve pronto."}
    </MascotAdvice>
    {/* Los temas se eligen libremente: solo uno que el profesor bloqueó no se puede abrir. */}
    <TopicGrid>{active.map((topic, index) => {
      const blocked = access.data?.find((row) => row.topic_id === topic.id)?.is_blocked ?? false;
      const result = progress.data?.find((row) => row.topic_id === topic.id);
      const waitingForOtherTopic = pickedTopic !== null && pickedTopic.id !== topic.id;
      const isPicked = pickedTopic?.id === topic.id;
      return <TopicCard key={topic.id} index={index} disabled={waitingForOtherTopic}
        className={blocked ? "opacity-55" : waitingForOtherTopic ? "pointer-events-none opacity-40" : isPicked ? "border-primary" : "hover:border-primary"}
        badge={blocked ? <BlockedBadge />
          : result ? <span className="grid h-7 w-7 place-items-center rounded-full bg-primary text-on-primary" role="img" aria-label="Practicado"><Check size={16} strokeWidth={3} /></span>
          : <span className="rounded-lg bg-primary-soft px-2 py-1 text-xs font-semibold text-primary-text">Nuevo</span>}
        extra={stars.data?.enabled && <div className="flex items-center gap-1.5">
          <StarSlots best={stars.data.topics.find((row) => row.topic_id === topic.id)?.best_stars ?? 0} />
          <MedalRulesHelp className="relative z-10 h-6! w-6!" />
        </div>}
        title={blocked ? topic.name : <Link to={`/estudiante/temas/${topic.id}/sesion`} aria-label={`${result ? "Continuar práctica" : "Iniciar práctica"}: ${topic.name}`} onClick={(event) => pickTopic(event, topic)} className={TOPIC_ACTION_CLASS}>{topic.name}</Link>}>
        <ProgressBar value={result?.correct_percentage ?? 0} size="sm" />
        <p className="mt-2 text-sm text-fg-muted">{result ? <><span className="font-semibold tabular-nums text-primary-text">{result.correct_percentage}%</span> · {result.completed_sessions} sesiones</> : "Sin datos"}</p>
        {topic.material_url && <a className="relative z-10 mt-1 inline-flex items-center gap-1 text-sm font-medium text-primary-text hover:underline" href={topic.material_url} target="_blank" rel="noreferrer">Material <ExternalLink size={13} /></a>}
      </TopicCard>;
    })}</TopicGrid>
  </div>;
}
