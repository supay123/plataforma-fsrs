import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Alert, Button, Card, EmptyState } from "../../components/ui";
import { PageSkeleton } from "../../components/ui/skeleton";
import { useAuth } from "../../features/auth/AuthProvider";
import { getCurrentRoom } from "../../features/live/api";
import { HostLobby } from "../../features/live/HostLobby";
import { HostQuiz } from "../../features/live/HostQuiz";
import { currentRoomQueryKey } from "../../features/live/room-queries";
import { useCloseRoomOnTabClose } from "../../features/live/use-close-room-on-tab-close";

/** La sala del anfitrión en su propia pestaña: espera de participantes, preguntas y final. Al cerrar la pestaña, la sala se cierra. */
export function HostRoomPage() {
  const { profile } = useAuth();
  const room = useQuery({ queryKey: currentRoomQueryKey, queryFn: getCurrentRoom });

  useCloseRoomOnTabClose(room.data?.id ?? null);

  if (room.isLoading || !profile) return <PageSkeleton rows={2} rowHeight={140} />;
  if (room.error) return <Alert tone="error">{room.error.message}</Alert>;
  if (!room.data) return <Card>
    <EmptyState mascot>No hay una sala abierta.</EmptyState>
    <div className="mt-4 flex flex-wrap justify-center gap-3">
      <Link to="/anfitrion"><Button type="button">Crear la sala</Button></Link>
      <Button type="button" variant="ghost" onClick={() => window.close()}>Cerrar pestaña</Button>
    </div>
  </Card>;
  return room.data.status === "lobby"
    ? <HostLobby key={room.data.id} room={room.data} hostId={profile.id} />
    : <HostQuiz key={room.data.id} room={room.data} hostId={profile.id} />;
}
