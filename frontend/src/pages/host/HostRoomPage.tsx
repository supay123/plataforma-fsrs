import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { Link } from "react-router-dom";
import { Alert, Button, Card, EmptyState } from "../../components/ui";
import { useCurtain } from "../../components/ui/curtain-context";
import { useAuth } from "../../features/auth/AuthProvider";
import { HostLobby } from "../../features/live/HostLobby";
import { HostQuiz } from "../../features/live/HostQuiz";
import { currentRoomQuery } from "../../features/live/room-queries";
import { useCloseRoomOnTabClose } from "../../features/live/use-close-room-on-tab-close";
import { preloadMascot } from "../../features/sessions/preload-mascot";

/** La sala del anfitrión en su propia pestaña: espera de participantes, preguntas y final. Al cerrar la pestaña, la sala se cierra. */
export function HostRoomPage() {
  const { profile } = useAuth();
  const room = useQuery(currentRoomQuery);

  useCloseRoomOnTabClose(room.data?.id ?? null);
  useCurtain(room.isLoading);
  useEffect(() => { preloadMascot(); }, []);

  if (room.isLoading || !profile) return null;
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
