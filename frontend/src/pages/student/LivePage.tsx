import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Alert, Card, EmptyState, PageHeader } from "../../components/ui";
import { PageSkeleton } from "../../components/ui/skeleton";
import { useModal } from "../../components/ui/use-modal";
import { useToast } from "../../components/ui/use-toast";
import { useAuth } from "../../features/auth/AuthProvider";
import { leaveRoom } from "../../features/live/api";
import { JoinRoomForm } from "../../features/live/JoinRoomForm";
import { ResumeRoomCard } from "../../features/live/ResumeRoomCard";
import { currentRoomQuery, currentRoomQueryKey } from "../../features/live/room-queries";
import { StudentRoom } from "../../features/live/StudentRoom";
import { useLiveSettings } from "../../features/live/use-live-settings";
import { normalizeError } from "../../lib/api/errors";

/** "En vivo": escribir el código de una sala y responder junto con los demás estudiantes. */
export function StudentLivePage() {
  const { profile } = useAuth();
  const client = useQueryClient();
  const modal = useModal();
  const toast = useToast();
  const settings = useLiveSettings(true);
  const room = useQuery(currentRoomQuery);
  // Quien entra a una sala en esta visita pasa directo a ella; quien llega y ya estaba dentro elige si vuelve o sale.
  const [entered, setEntered] = useState(false);
  const leaveCurrent = useMutation({
    mutationFn: () => leaveRoom(room.data!.id),
    onSuccess: () => { setEntered(false); void client.invalidateQueries({ queryKey: currentRoomQueryKey }); },
    onError: async (error) => toast.error((await normalizeError(error)).message),
  });

  if (settings.isLoading || !room.isFetchedAfterMount || !profile) return <PageSkeleton rows={1} rowHeight={200} />;
  const failure = settings.error ?? room.error;
  const insideRoom = Boolean(room.data) && entered;
  return <>
    {/* Dentro de la sala no hay título: en un celular le quitaría sitio a las alternativas. */}
    {!insideRoom && <PageHeader title="En vivo" description="Responde las mismas preguntas que tus compañeros, al mismo tiempo." />}
    {failure ? <Alert tone="error">{failure.message}</Alert>
      : room.data
        ? entered
          ? <StudentRoom key={room.data.id} room={room.data} userId={profile.id} onLeft={() => setEntered(false)} />
          : <ResumeRoomCard room={room.data} leaving={leaveCurrent.isPending} onResume={() => setEntered(true)} onLeave={() => modal.warning({
            title: "Salir de la sala",
            body: <p>Saldrás de la sala. Si ya empezó la prueba, no podrás volver a entrar.</p>,
            confirmLabel: "Salir definitivamente",
            onConfirm: () => leaveCurrent.mutateAsync(),
          })} />
        : !settings.data?.enabled ? <Card><EmptyState mascot>Esta opción ya no está disponible.</EmptyState></Card>
          : <JoinRoomForm
            onJoined={(joined) => { client.setQueryData(currentRoomQueryKey, joined); setEntered(true); }}
            onAlreadyInRoom={() => { void client.invalidateQueries({ queryKey: currentRoomQueryKey }); }} />}
  </>;
}
