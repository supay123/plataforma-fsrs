import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Alert, Button, Card, EmptyState, PageHeader } from "../../components/ui";
import { PageSkeleton } from "../../components/ui/skeleton";
import { useModal } from "../../components/ui/use-modal";
import { useToast } from "../../components/ui/use-toast";
import { normalizeError } from "../../lib/api/errors";
import { closeActiveRooms, getLiveSettings, type LiveTopic } from "../../features/live/api";
import { currentRoomQueryKey } from "../../features/live/room-queries";
import { RoomSetupModal } from "../../features/live/RoomSetupModal";
import { TopicPicker } from "../../features/live/TopicPicker";

/** Inicio del anfitrión: elegir un tema para crear una sala (la sala se juega en su propia pestaña). */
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
  const [topic, setTopic] = useState<LiveTopic | null>(null);

  if (settings.isLoading) return <PageSkeleton rows={2} rowHeight={140} />;
  const failure = settings.error;
  return <>
    <PageHeader title="Crear la sala" description="Elige el tema, comparte el código y mira cómo responden tus estudiantes."
      actions={settings.data?.enabled ? <Button type="button" variant="secondary" onClick={() => modal.warning({
        title: "Cerrar todas las salas",
        body: <p>Se cerrarán tus salas abiertas y los estudiantes que estén dentro saldrán de ellas. Úsalo si una sala quedó abierta sin pestaña.</p>,
        confirmLabel: "Cerrar todas",
        onConfirm: () => closeAll.mutateAsync(),
      })}>Cerrar todas las salas</Button> : undefined} />
    {failure ? <Alert tone="error">{failure.message}</Alert>
      : !settings.data?.enabled ? <Card><EmptyState mascot>Esta opción ya no está disponible.</EmptyState></Card>
        : <>
          <TopicPicker onSelect={setTopic} />
          {topic && <RoomSetupModal topic={topic} onCancel={() => setTopic(null)} />}
        </>}
  </>;
}
