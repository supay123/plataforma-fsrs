import { ChevronLeft } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Alert, Button, Card } from "../../components/ui";
import { Skeleton } from "../../components/ui/skeleton";
import { formatDate } from "../../lib/dates";
import { getSavedRanking } from "./api";
import { HostPodium } from "./HostPodium";
import { savedRankingQueryKey } from "./room-queries";

/** Un resultado final guardado: el podio y el resto del ranking, sin animación. */
export function SavedRankingDetail({ rankingId, onBack }: { rankingId: string; onBack: () => void }) {
  const detail = useQuery({ queryKey: savedRankingQueryKey(rankingId), queryFn: () => getSavedRanking(rankingId) });

  return <div className="grid gap-6">
    <div><Button type="button" variant="ghost" onClick={onBack}><ChevronLeft aria-hidden="true" className="h-4 w-4" />Volver</Button></div>
    {detail.isLoading ? <div role="status" aria-busy="true" aria-label="Cargando el resultado"><Skeleton height={320} rounded="2xl" /></div>
      : detail.error ? <Alert tone="error">{detail.error.message}</Alert>
        : detail.data && <Card>
          <h2 className="type-heading text-lg">{detail.data.ranking.topic_name}</h2>
          <p className="mt-1 text-sm text-fg-muted">{formatDate(detail.data.ranking.created_at)} · Código {detail.data.ranking.room_code} · {detail.data.ranking.player_count} {detail.data.ranking.player_count === 1 ? "estudiante" : "estudiantes"}</p>
          <div className="mt-6"><HostPodium ranking={detail.data.entries} animate={false} /></div>
        </Card>}
  </div>;
}
