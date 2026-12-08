import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Card, EmptyState, PageHeader } from "../../components/ui";
import { useModal } from "../../components/ui/use-modal";
import { useToast } from "../../components/ui/use-toast";
import { normalizeError } from "../../lib/api/errors";
import { listStudentCourses } from "../../features/courses/api";
import { CourseTile, CourseTilesSkeleton, MyCourses } from "../../features/courses/CourseTiles";
import { closeActiveRooms, getLiveSettings } from "../../features/live/api";
import { currentRoomQueryKey } from "../../features/live/room-queries";

/** Inicio del anfitrión: sus cursos, para elegir el tema de una sala. */
export function HostRoomsPage() {
  const settings = useQuery({ queryKey: ["live-settings", "own"], queryFn: () => getLiveSettings() });
  const client = useQueryClient();
  const modal = useModal();
  const toast = useToast();
  const closeAll = useMutation({
    mutationFn: closeActiveRooms,
    onSuccess: ({ closed }) => {
      toast.success(closed === 0 ? "No tenías salas abiertas." : "Tus salas se cerraron.");
      return client.invalidateQueries({ queryKey: currentRoomQueryKey });
    },
    onError: async (error) => { toast.error((await normalizeError(error)).message); },
  });
  const courses = useQuery({ queryKey: ["student-courses"], queryFn: listStudentCourses });

  if (settings.isLoading || courses.isLoading) return <CourseTilesSkeleton />;
  const failure = settings.error ?? courses.error;
  return <>
    <PageHeader title="Crear la sala" description="Elige el curso y el tema, comparte el código y mira cómo responden."
      actions={settings.data?.enabled ? <Button type="button" variant="secondary" onClick={() => modal.warning({
        title: "Cerrar todas las salas",
        body: <p>Se cerrarán tus salas abiertas y los estudiantes que estén dentro saldrán de ellas. Úsalo si una sala quedó abierta sin pestaña.</p>,
        confirmLabel: "Cerrar todas",
        onConfirm: () => closeAll.mutateAsync(),
      })}>Cerrar todas las salas</Button> : undefined} />
    {failure ? <Alert tone="error">{failure.message}</Alert>
      : !settings.data?.enabled ? <Card><EmptyState mascot>Esta opción ya no está disponible.</EmptyState></Card>
        : <MyCourses courses={courses.data ?? []} renderCourse={(course, index) => <CourseTile key={course.id} to={`/anfitrion/cursos/${course.id}`} name={course.name} description={course.description} index={index} />} />}
  </>;
}
