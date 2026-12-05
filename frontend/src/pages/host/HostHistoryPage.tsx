import { useState } from "react";
import { PageHeader } from "../../components/ui";
import { SavedRankingDetail } from "../../features/live/SavedRankingDetail";
import { SavedRankingsList } from "../../features/live/SavedRankingsList";

/** Historial del anfitrión: resultados finales de sus salas anteriores. */
export function HostHistoryPage() {
  const [rankingId, setRankingId] = useState<string | null>(null);

  return <>
    <PageHeader title="Historial" description="Revisa los resultados de tus salas anteriores." />
    {rankingId ? <SavedRankingDetail rankingId={rankingId} onBack={() => setRankingId(null)} /> : <SavedRankingsList onOpen={setRankingId} />}
  </>;
}
