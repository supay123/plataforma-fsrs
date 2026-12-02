import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Alert, Card, EmptyState, PageHeader } from "../../components/ui";
import { PageSkeleton } from "../../components/ui/skeleton";
import { useAuth } from "../../features/auth/AuthProvider";
import { getCurrentRoom, getLiveSettings, type LiveTopic } from "../../features/live/api";
import { HostLobby } from "../../features/live/HostLobby";
import { HostQuiz } from "../../features/live/HostQuiz";
import { currentRoomQueryKey } from "../../features/live/room-queries";
import { RoomSetupModal } from "../../features/live/RoomSetupModal";
import { SavedRankingDetail } from "../../features/live/SavedRankingDetail";
import { SavedRankingsList } from "../../features/live/SavedRankingsList";
import { TopicPicker } from "../../features/live/TopicPicker";

/** Inicio del anfitrión: elegir un tema para abrir una sala, el lobby de la sala abierta o la sala en marcha. */
export function HostRoomsPage() {
  const { profile } = useAuth();
  const settings = useQuery({ queryKey: ["live-settings", "own"], queryFn: () => getLiveSettings() });
  const room = useQuery({ queryKey: currentRoomQueryKey, queryFn: getCurrentRoom });
  const [topic, setTopic] = useState<LiveTopic | null>(null);
  const [rankingId, setRankingId] = useState<string | null>(null);

  if (settings.isLoading || room.isLoading || !profile) return <PageSkeleton rows={2} rowHeight={140} />;
  const failure = settings.error ?? room.error;
  return <>
    <PageHeader title="Salas en vivo" description="Abre una sala, comparte el código y mira cómo responden tus estudiantes." />
    {failure ? <Alert tone="error">{failure.message}</Alert>
      : room.data
        ? room.data.status === "lobby" ? <HostLobby key={room.data.id} room={room.data} hostId={profile.id} /> : <HostQuiz key={room.data.id} room={room.data} hostId={profile.id} />
        : !settings.data?.enabled ? <Card><EmptyState mascot>Esta opción ya no está disponible.</EmptyState></Card>
          : <>
            {rankingId ? <SavedRankingDetail rankingId={rankingId} onBack={() => setRankingId(null)} /> : <div className="grid gap-10">
              <div><p className="mb-4 text-sm text-fg-muted">Elige el tema de la sala.</p><TopicPicker onSelect={setTopic} /></div>
              <SavedRankingsList onOpen={setRankingId} />
            </div>}
            {topic && <RoomSetupModal topic={topic} onCancel={() => setTopic(null)} />}
          </>}
  </>;
}
